import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Sex } from '@prisma/client';
import { computeEgfrCkdEpi2021 } from '../common/reference.util';
import { getUnitCatalog, standardUnit, toStandard } from '../common/units.util';
import { modelServiceHeaders } from '../common/model-client.util';
import { PrismaService } from '../prisma/prisma.service';
import { EvaluateDto } from './dto/evaluate.dto';
import { buildOutOfRange, RuleItem } from './lab-effects';
import { extractPdfLines, parseEnabizLines, parseLabCsv, ParsedReport } from './lab-report.parser';

interface ModelResponse {
  model_version: string;
  top3: Array<{ specialty: string; probability: number; lift?: number }>;
  rule_check: {
    all_normal: boolean;
    missing_required: string[];
    critical: RuleItem[];
    abnormal: RuleItem[];
  };
  explanations: Array<{ rank: number; feature: string; text: string }>;
  disclaimer?: string;
  warnings?: string[];
}

export type UploadKind = 'pdf' | 'csv';

/**
 * Halka açık bilgilendirme modülü. Veritabanına, denetim kaydına ve loglara tahlil
 * değeri YAZMAZ; yalnızca katalog (tahlil adları, bölüm adları) okunur.
 */
@Injectable()
export class PublicService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  /** Dosya türü uzantıdan değil içerikten anlaşılır. */
  detectKind(buf: Buffer): UploadKind | null {
    if (buf.subarray(0, 5).toString('latin1') === '%PDF-') return 'pdf';
    // Metin: NUL bayt yok ve UTF-8 olarak çözülebiliyor
    if (buf.includes(0)) return null;
    try {
      new TextDecoder('utf-8', { fatal: true }).decode(buf);
      return 'csv';
    } catch {
      return null;
    }
  }

  async parseUpload(buf: Buffer): Promise<ParsedReport & { kind: UploadKind; message?: string }> {
    const kind = this.detectKind(buf);
    if (!kind) {
      throw new BadRequestException('Yalnızca PDF veya CSV dosyası yüklenebilir.');
    }
    if (kind === 'csv') {
      const r = parseLabCsv(buf.toString('utf-8'));
      if (r.labs.length === 0) {
        throw new BadRequestException('CSV dosyasında tanınan tahlil bulunamadı. Şablonu kullanın.');
      }
      return { kind, ...r };
    }

    let lines;
    try {
      lines = await extractPdfLines(new Uint8Array(buf));
    } catch {
      throw new BadRequestException('PDF dosyası açılamadı. Dosya bozuk veya parolalı olabilir.');
    }
    if (lines.length === 0) {
      throw new BadRequestException(
        'Bu PDF\'te okunabilir metin yok (taranmış belge olabilir). Değerleri formla girin.',
      );
    }
    const r = parseEnabizLines(lines);
    if (r.labs.length === 0) {
      throw new BadRequestException(
        'Bu PDF\'te tanınan tahlil bulunamadı. Şu an e-Nabız tahlil çıktısı desteklenir; değerleri formla girebilirsiniz.',
      );
    }
    return { kind, ...r };
  }

  /** Form ve onay tablosu için tahlil listesi (giriş gerektirmez) */
  async listLabTests() {
    const tests = await this.prisma.labTest.findMany({
      orderBy: [{ requiredCore: 'desc' }, { id: 'asc' }],
      select: { code: true, nameTr: true, unit: true, requiredCore: true },
    });
    const catalog = getUnitCatalog();
    return tests.map((t) => ({ ...t, units: (catalog.byCode.get(t.code) ?? [{ unit: t.unit }]).map((o) => o.unit) }));
  }

  async evaluate(dto: EvaluateDto) {
    const tests = await this.prisma.labTest.findMany({ select: { code: true, nameTr: true, unit: true } });
    const known = new Map(tests.map((t) => [t.code, t]));
    const labs: Array<{ code: string; value: number; unit: string }> = [];
    const seen = new Set<string>();
    for (const item of dto.labs) {
      const code = item.code.trim();
      if (!known.has(code)) throw new BadRequestException(`Bilinmeyen tahlil: ${code}`);
      if (seen.has(code)) throw new BadRequestException(`Aynı tahlil birden fazla kez girilemez: ${code}`);
      const conv = toStandard(code, item.value, item.unit);
      if (!conv) throw new BadRequestException(`'${code}' için tanımsız birim: ${item.unit}`);
      seen.add(code);
      labs.push({ code, value: conv.value, unit: standardUnit(code)! });
    }
    const crea = labs.find((l) => l.code === 'crea');
    if (!seen.has('egfr') && crea && known.has('egfr')) {
      labs.push({ code: 'egfr', value: computeEgfrCkdEpi2021(crea.value, dto.age, dto.sex as Sex), unit: standardUnit('egfr')! });
    }

    const baseUrl = this.config.get<string>('MODEL_SERVICE_URL', 'http://localhost:8000').replace(/\/$/, '');
    let data: ModelResponse;
    try {
      const res = await fetch(`${baseUrl}/v1/predict`, {
        method: 'POST',
        headers: modelServiceHeaders(this.config),
        body: JSON.stringify({ age: dto.age, sex: dto.sex, labs }),
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      data = (await res.json()) as ModelResponse;
    } catch {
      // Hata ayrıntısı (girilen değerler) kullanıcıya veya loga yazılmaz
      throw new ServiceUnavailableException('Değerlendirme servisine şu an ulaşılamıyor. Lütfen daha sonra tekrar deneyin.');
    }

    const specialties = await this.prisma.specialty.findMany({ select: { code: true, nameTr: true, isReferral: true } });
    const specByCode = new Map(specialties.map((s) => [s.code, s]));
    const top3 = data.top3.map((t, i) => ({
      rank: i + 1,
      code: t.specialty,
      nameTr: specByCode.get(t.specialty)?.nameTr ?? t.specialty,
      isReferral: specByCode.get(t.specialty)?.isReferral ?? true,
      probability: t.probability,
    }));
    const allNormalNoReferral = Boolean(data.rule_check?.all_normal) && top3[0]?.code === 'NO_REFERRAL';
    // Sıralama öncelik sırasıdır (nadir bölümler öne alınır); en olası sonuç ayrıca bildirilir
    const mostLikely = [...top3].sort((a, b) => b.probability - a.probability)[0];

    // Halka açık sayfada gerekçe yalnızca referans dışındaki tahliller için gösterilir.
    // Yaş, cinsiyet ve aralık içindeki değerler (SHAP'ın küçük kaymaları) kullanıcıyı yanıltır.
    const outOfRange = new Set(
      [...(data.rule_check?.abnormal ?? []), ...(data.rule_check?.critical ?? [])].map((a) => a.code),
    );
    const explanations = allNormalNoReferral
      ? []
      : (data.explanations ?? [])
          .filter((e) => outOfRange.has(e.feature))
          // "Bu değer … önerisini en çok destekleyen … etkendir." kuyruğu atılır; sıra numarası
          // elenen maddeler yüzünden yanlış olurdu.
          .map((e) => e.text.replace(/\s*Bu değer .*etkendir\.?\s*$/u, '').trim());

    return {
      modelVersion: data.model_version,
      top3,
      // Sayfanın üstündeki genel kritik uyarı için; değerler ve etkileri outOfRange içindedir
      hasCriticalValue: (data.rule_check?.critical?.length ?? 0) > 0,
      allNormalNoReferral,
      noReferralMostLikely: mostLikely?.code === 'NO_REFERRAL',
      explanations,
      anyOutOfRange: outOfRange.size > 0,
      // Modelin nedenleri arasında olmasa da tüm referans dışı değerler, olası etkileriyle
      outOfRange: buildOutOfRange(data.rule_check?.abnormal ?? [], data.rule_check?.critical ?? [], known),
      missingRequired: data.rule_check?.missing_required ?? [],
      ageWarning: dto.age < 20,
      fewLabs: (data.warnings ?? []).includes('few_labs'),
      disclaimer: data.disclaimer ?? null,
    };
  }
}
