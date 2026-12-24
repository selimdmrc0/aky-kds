/**
 * Tahlil raporu okuyucuları (CSV ve metinli e-Nabız PDF'i).
 *
 * Gizlilik: okuyucu ad soyad ve sağlık tesisi satırlarına hiç bakmaz; yalnızca tahlil
 * satırlarını, cinsiyeti ve yaşı (doğum tarihi + rapor tarihinden) çıkarır. Dosya ve
 * okunan değerler hiçbir yere yazılmaz.
 */
import { findUnitOption, getUnitCatalog, standardUnit } from '../common/units.util';
import { matchLabName } from './lab-names';

export type ReportSex = 'MALE' | 'FEMALE';

export interface ParsedLab {
  code: string;
  value: number;
  /** Rapordaki birim (tanınan yazımı); boşsa standart birim varsayılır */
  unit: string | null;
  /** Birim tanındı mı? false ise kullanıcı birimi seçmeli */
  unitRecognized: boolean;
  /** Rapordaki ad */
  sourceName: string;
}

export interface SkippedRow {
  sourceName: string;
  value: string;
  reason: string;
}

export interface ParsedReport {
  labs: ParsedLab[];
  skipped: SkippedRow[];
  age: number | null;
  sex: ReportSex | null;
}

// ─────────────────────────── ortak yardımcılar ───────────────────────────

/** "3,65" / "3.42" / "1.234,5" -> sayı; sayı değilse null */
export function parseDecimal(raw: string): number | null {
  let s = raw.trim().replace(/\s/g, '');
  if (!/^[-+]?[\d.,]+$/.test(s)) return null;
  if (s.includes('.') && s.includes(',')) {
    s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else {
    s = s.replace(',', '.');
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function cleanUnit(raw: string | null | undefined): string | null {
  const u = (raw ?? '').trim();
  if (!u || u === '-' || /^birim\s*yok$/i.test(u)) return null;
  return u;
}

/** Ad + değer + birim satırını işler; tanınırsa labs'e, değilse skipped'e ekler. */
function addRow(
  out: ParsedReport,
  seen: Set<string>,
  sourceName: string,
  rawValue: string,
  rawUnit: string | null,
  allowedCodes?: Set<string>,
): void {
  const name = sourceName.trim();
  if (!name) return;
  const m = matchLabName(name);
  if (!m || (allowedCodes && !allowedCodes.has(m.code))) {
    out.skipped.push({ sourceName: name, value: rawValue, reason: 'Model bu tahlili kullanmıyor' });
    return;
  }
  const value = parseDecimal(rawValue);
  if (value == null) {
    out.skipped.push({ sourceName: name, value: rawValue, reason: 'Sayısal bir sonuç değil' });
    return;
  }
  if (value < 0) {
    out.skipped.push({ sourceName: name, value: rawValue, reason: 'Negatif değer' });
    return;
  }
  if (seen.has(m.code)) {
    out.skipped.push({ sourceName: name, value: rawValue, reason: 'Bu tahlil raporda birden fazla kez var' });
    return;
  }

  let unit = cleanUnit(rawUnit);
  if (m.isUrea) {
    // Üre: mg/dL ise "mg/dL üre" (BUN'a çevrilir); mmol/L üre = mmol/L BUN
    unit = unit && /mmol/i.test(unit) ? unit : `${unit ?? 'mg/dL'} üre`;
  }
  const opt = unit ? findUnitOption(m.code, unit) : undefined;
  seen.add(m.code);
  out.labs.push({
    code: m.code,
    value,
    unit: opt ? opt.unit : unit,
    unitRecognized: unit == null || opt != null,
    sourceName: name,
  });
}

/** Doğum tarihi ve rapor tarihinden tam yaş */
export function ageAt(birth: Date, at: Date): number {
  let age = at.getFullYear() - birth.getFullYear();
  const m = at.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && at.getDate() < birth.getDate())) age--;
  return age;
}

function parseTrDate(s: string): Date | null {
  const m = s.match(/(\d{2})\.(\d{2})\.(\d{4})/);
  if (!m) return null;
  return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
}

// ─────────────────────────────── CSV ───────────────────────────────

/**
 * Şablon: `tahlil,deger,birim` (başlık satırı isteğe bağlı). Ayraç `,` veya `;`
 * (Türkçe Excel). "tahlil" alanı kod (hgb) ya da rapordaki ad (Hemoglobin) olabilir.
 */
export function parseLabCsv(text: string): ParsedReport {
  const out: ParsedReport = { labs: [], skipped: [], age: null, sex: null };
  const seen = new Set<string>();
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
  if (lines.length === 0) return out;
  const delim = (lines[0].match(/;/g)?.length ?? 0) >= (lines[0].match(/,/g)?.length ?? 0) && lines[0].includes(';') ? ';' : ',';
  const splitLine = (l: string) => l.split(delim).map((c) => c.trim().replace(/^"(.*)"$/, '$1'));

  let start = 0;
  const head = splitLine(lines[0]).map((h) => h.toLocaleLowerCase('tr-TR'));
  if (head.some((h) => /tahlil|test|kod|ad/.test(h)) && parseDecimal(head[1] ?? '') == null) start = 1;

  for (const line of lines.slice(start)) {
    const [name, value, unit] = splitLine(line);
    if (!name) continue;
    if (/^(yas|yaş)$/i.test(name)) {
      const v = parseDecimal(value ?? '');
      if (v != null) out.age = Math.round(v);
      continue;
    }
    if (/^cinsiyet$/i.test(name)) {
      out.sex = /^k|^f/i.test(value ?? '') ? 'FEMALE' : /^e|^m/i.test(value ?? '') ? 'MALE' : null;
      continue;
    }
    addRow(out, seen, name, value ?? '', unit ?? null);
  }
  return out;
}

// ─────────────────────────────── PDF ───────────────────────────────

export interface PdfTextItem {
  x: number;
  str: string;
}

export interface PdfLine {
  page: number;
  y: number;
  items: PdfTextItem[];
}

/** Metinli PDF'ten satırları çıkarır (aynı y'deki parçalar tek satır). */
export async function extractPdfLines(data: Uint8Array): Promise<PdfLine[]> {
  // pdfjs-dist yalnızca ESM; Node 22'nin yerel `require(esm)` desteğiyle yüklenir.
  // createRequire, test ortamında (Jest) da Node'un kendi yükleyicisini kullanır.
  const nodeModule = (process as unknown as { getBuiltinModule(id: string): typeof import('node:module') }).getBuiltinModule('node:module');
  const pdfjs = nodeModule.createRequire(__filename)('pdfjs-dist/legacy/build/pdf.mjs');
  const task = pdfjs.getDocument({
    data,
    isEvalSupported: false,
    disableFontFace: true,
    useSystemFonts: false,
    verbosity: 0,
  });
  const doc = await task.promise;
  const lines: PdfLine[] = [];
  try {
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      const rows = new Map<number, PdfTextItem[]>();
      for (const it of tc.items as Array<{ str: string; transform: number[] }>) {
        if (!it.str || !it.str.trim()) continue;
        const y = Math.round(it.transform[5]);
        // y farkı 2 birimden azsa aynı satır say
        let key = y;
        for (const k of rows.keys()) if (Math.abs(k - y) <= 2) key = k;
        const list = rows.get(key) ?? [];
        list.push({ x: it.transform[4], str: it.str });
        rows.set(key, list);
      }
      for (const [y, items] of [...rows.entries()].sort((a, b) => b[0] - a[0])) {
        lines.push({ page: p, y, items: items.sort((a, b) => a.x - b.x) });
      }
    }
  } finally {
    await task.destroy();
  }
  return lines;
}

const URINE_GROUP = /IDRAR|İDRAR|URIN|GAITA|GAİTA|DIŞKI|DISKI/i;
const HBA1C_GROUP = /A1C/i;
const FOOTER = /enabiz\.gov\.tr|Sayfa\s+\d+\s*\/\s*\d+|^0 ?850/i;

/**
 * e-Nabız "Tahlil Sonuçları" PDF düzeni:
 * sütunlar Tarih | Tahlil | Sonuç | Sonuç Birimi | Referans Değeri; her sayfada
 * başlık satırı tekrarlanır. Grup başlıkları (TAM KAN SAYIMI, TAM İDRAR ANALİZİ …)
 * tarih sütunuyla aynı satırdadır. Taşan birim ("mL/dk/" + "1,73m^2") bir alt satıra geçer.
 */
export function parseEnabizLines(lines: PdfLine[]): ParsedReport {
  const out: ParsedReport = { labs: [], skipped: [], age: null, sex: null };
  const seen = new Set<string>();

  // Başlık: cinsiyet, doğum tarihi, rapor tarihi (ad soyad satırı okunmaz)
  let birth: Date | null = null;
  let reportDate: Date | null = null;
  for (const l of lines.filter((x) => x.page === 1)) {
    const text = l.items.map((i) => i.str.trim()).join(' ');
    const sx = text.match(/Cinsiyet:?\s*(\S+)/i);
    if (sx) {
      const v = sx[1].toLocaleLowerCase('tr-TR');
      out.sex = v.startsWith('kad') ? 'FEMALE' : v.startsWith('erk') ? 'MALE' : null;
    }
    const b = text.match(/Doğum\s+Tarihi:?\s*(\d{2}\.\d{2}\.\d{4})/i);
    if (b) birth = parseTrDate(b[1]);
    const r = text.match(/(?:^|\s)Tarih:\s*(\d{2}\.\d{2}\.\d{4})/);
    if (r) reportDate = parseTrDate(r[1]);
  }
  if (birth && reportDate) {
    const a = ageAt(birth, reportDate);
    if (a >= 0 && a <= 120) out.age = a;
  }

  // Sütun konumları her sayfanın başlık satırından okunur
  type Cols = { name: number; value: number; unit: number; ref: number };
  const colsByPage = new Map<number, Cols>();
  for (const l of lines) {
    const t = (s: string) => l.items.find((i) => i.str.trim() === s)?.x;
    const name = t('Tahlil');
    const value = t('Sonuç');
    if (name != null && value != null && name < value) {
      const prev = colsByPage.get(l.page);
      colsByPage.set(l.page, { name, value, unit: prev?.unit ?? value + 80, ref: prev?.ref ?? value + 160 });
    }
    const unit = t('Birimi');
    const ref = t('Değeri');
    if (unit != null && ref != null) {
      const prev = colsByPage.get(l.page);
      colsByPage.set(l.page, { name: prev?.name ?? 0, value: prev?.value ?? 0, unit, ref });
    }
  }
  if (colsByPage.size === 0) return out;

  // Tablo alanı: her sayfada başlık satırının altı, alt bilgi (enabiz.gov.tr, Sayfa x / y) üstü
  const headerY = new Map<number, number>();
  const footerY = new Map<number, number>();
  for (const l of lines) {
    const joined = l.items.map((i) => i.str).join(' ');
    if (l.items.some((i) => i.str.trim() === 'Tahlil')) headerY.set(l.page, Math.min(l.y, headerY.get(l.page) ?? Infinity));
    if (l.items.some((i) => /^(Birimi|Değeri)$/.test(i.str.trim()))) headerY.set(l.page, Math.min(l.y, headerY.get(l.page) ?? Infinity));
    if (FOOTER.test(joined)) footerY.set(l.page, Math.max(l.y, footerY.get(l.page) ?? -Infinity));
  }

  let group = '';
  let lastY: { page: number; y: number } | null = null;
  let pending: { name: string; value: string; unit: string | null } | null = null;
  const flush = () => {
    if (!pending) return;
    if (URINE_GROUP.test(group)) {
      out.skipped.push({ sourceName: pending.name, value: pending.value, reason: 'İdrar/dışkı tahlili (model kan değerlerini kullanır)' });
    } else {
      addRow(out, seen, pending.name, pending.value, pending.unit, HBA1C_GROUP.test(group) ? new Set(['hba1c']) : undefined);
    }
    pending = null;
  };

  for (const l of lines) {
    const cols = colsByPage.get(l.page);
    if (!cols) continue;
    if (l.y >= (headerY.get(l.page) ?? Infinity)) continue;
    if (l.y <= (footerY.get(l.page) ?? -Infinity)) continue;
    const near = lastY != null && lastY.page === l.page && lastY.y - l.y <= 16;
    const tol = 6;
    const nameParts: string[] = [];
    const valueParts: string[] = [];
    const unitParts: string[] = [];
    let leftText = '';
    for (const it of l.items) {
      const s = it.str.trim();
      if (it.x >= cols.ref - tol) continue; // referans sütunu kullanılmaz
      if (it.x >= cols.unit - tol) unitParts.push(s);
      else if (it.x >= cols.value - tol) valueParts.push(s);
      else if (it.x >= cols.name - tol) nameParts.push(s);
      else leftText += s;
    }
    const name = nameParts.join(' ').trim();
    const value = valueParts.join(' ').trim();
    const unit = unitParts.join('').trim();

    // Sayfa başlığı / tablo başlığı
    if (name === 'Tahlil' || value === 'Sonuç' || unit === 'Birimi' || /Sonuç|Birimi/.test(unit)) continue;

    // Grup başlığı ya da yalnızca tarih satırı: tarih sütununda tarih var, sonuç yok
    if (/\d{2}\.\d{2}\.\d{4}/.test(leftText) && !value) {
      flush();
      group = name;
      continue;
    }

    if (name && value) {
      flush();
      pending = { name, value, unit: unit || null };
      lastY = { page: l.page, y: l.y };
      continue;
    }

    // Devam satırı (hemen altta): taşan birim ("1,73m^2", "mikrolt") veya taşan ad ("HORMON)")
    if (pending && !value && near) {
      if (unit && !name) {
        pending.unit = `${pending.unit ?? ''}${unit}`;
        continue;
      }
      if (name && !unit) {
        pending.name = `${pending.name} ${name}`;
        continue;
      }
    }
  }
  flush();

  // eGFR raporda yanlış birimle (ör. mg/dL) geldiyse atla; kreatininden hesaplanır
  const egfr = out.labs.find((x) => x.code === 'egfr');
  if (egfr && !egfr.unitRecognized) {
    out.labs = out.labs.filter((x) => x !== egfr);
    out.skipped.push({
      sourceName: egfr.sourceName,
      value: String(egfr.value),
      reason: 'Birimi hatalı; eGFR kreatininden hesaplanacak',
    });
  }
  return out;
}

/** Katalogda olmayan bir kod çıkmadığından emin olmak için (savunma amaçlı) */
export function isKnownCode(code: string): boolean {
  return standardUnit(code, getUnitCatalog()) != null;
}
