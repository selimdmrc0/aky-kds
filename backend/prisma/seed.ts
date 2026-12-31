import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  CaseStatus,
  DecisionReason,
  DecisionType,
  NotificationChannel,
  NotificationTemplate,
  PredictionStatus,
  PrismaClient,
  ResultFlag,
  Role,
  Sex,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { AuditService } from '../src/audit/audit.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { standardUnit } from '../src/common/units.util';
import { computeEgfrCkdEpi2021, evaluateLabFlag, pickReferenceRange } from '../src/common/reference.util';

const prisma = new PrismaClient();

const REQUIRED_CORE = new Set([
  'hgb', 'hct', 'wbc', 'plt', 'mcv', 'crea', 'bun', 'glu', 'alt', 'ast', 'na', 'k', 'ca', 'alb', 'tbil',
]);

const SPECIALTIES = [
  { code: 'HEMATOLOGY', nameTr: 'Hematoloji', isReferral: true, isCritical: true, isActive: true },
  { code: 'ENDOCRINOLOGY', nameTr: 'Endokrinoloji', isReferral: true, isCritical: false, isActive: true },
  { code: 'NEPHROLOGY', nameTr: 'Nefroloji', isReferral: true, isCritical: true, isActive: true },
  { code: 'GASTROENTEROLOGY', nameTr: 'Gastroenteroloji / Hepatoloji', isReferral: true, isCritical: false, isActive: true },
  { code: 'CARDIOLOGY', nameTr: 'Kardiyoloji', isReferral: true, isCritical: true, isActive: true },
  { code: 'PULMONOLOGY', nameTr: 'Göğüs Hastalıkları', isReferral: true, isCritical: false, isActive: true },
  { code: 'NO_REFERRAL', nameTr: 'Sevk gerekmiyor', isReferral: false, isCritical: false, isActive: true },
];

// `model/src/features.py` (ldl hariç 46 tahlil) + `egfr` = 47 tahlil
const LAB_TESTS: Array<{ code: string; nameTr: string; unit: string }> = [
  { code: 'wbc', nameTr: 'Lökosit (WBC)', unit: '10^3/uL' },
  { code: 'lym_pct', nameTr: 'Lenfosit %', unit: '%' },
  { code: 'mono_pct', nameTr: 'Monosit %', unit: '%' },
  { code: 'neu_pct', nameTr: 'Nötrofil %', unit: '%' },
  { code: 'eos_pct', nameTr: 'Eozinofil %', unit: '%' },
  { code: 'baso_pct', nameTr: 'Bazofil %', unit: '%' },
  { code: 'lym_abs', nameTr: 'Lenfosit #', unit: '10^3/uL' },
  { code: 'mono_abs', nameTr: 'Monosit #', unit: '10^3/uL' },
  { code: 'neu_abs', nameTr: 'Nötrofil #', unit: '10^3/uL' },
  { code: 'eos_abs', nameTr: 'Eozinofil #', unit: '10^3/uL' },
  { code: 'baso_abs', nameTr: 'Bazofil #', unit: '10^3/uL' },
  { code: 'rbc', nameTr: 'Eritrosit (RBC)', unit: '10^6/uL' },
  { code: 'hgb', nameTr: 'Hemoglobin', unit: 'g/dL' },
  { code: 'hct', nameTr: 'Hematokrit', unit: '%' },
  { code: 'mcv', nameTr: 'MCV', unit: 'fL' },
  { code: 'mch', nameTr: 'MCH', unit: 'pg' },
  { code: 'mchc', nameTr: 'MCHC', unit: 'g/dL' },
  { code: 'rdw', nameTr: 'RDW', unit: '%' },
  { code: 'plt', nameTr: 'Trombosit', unit: '10^3/uL' },
  { code: 'mpv', nameTr: 'MPV', unit: 'fL' },
  { code: 'alt', nameTr: 'ALT', unit: 'U/L' },
  { code: 'ast', nameTr: 'AST', unit: 'U/L' },
  { code: 'alp', nameTr: 'ALP', unit: 'U/L' },
  { code: 'ggt', nameTr: 'GGT', unit: 'U/L' },
  { code: 'ldh', nameTr: 'LDH', unit: 'U/L' },
  { code: 'ck', nameTr: 'Kreatin kinaz (CK)', unit: 'U/L' },
  { code: 'tbil', nameTr: 'Total bilirubin', unit: 'mg/dL' },
  { code: 'alb', nameTr: 'Albümin', unit: 'g/dL' },
  { code: 'glob', nameTr: 'Globulin', unit: 'g/dL' },
  { code: 'tp', nameTr: 'Total protein', unit: 'g/dL' },
  { code: 'bun', nameTr: 'Kan üre azotu (BUN)', unit: 'mg/dL' },
  { code: 'crea', nameTr: 'Kreatinin', unit: 'mg/dL' },
  { code: 'ua', nameTr: 'Ürik asit', unit: 'mg/dL' },
  { code: 'glu', nameTr: 'Glukoz (açlık şartsız)', unit: 'mg/dL' },
  { code: 'tg', nameTr: 'Trigliserit (açlık şartsız)', unit: 'mg/dL' },
  { code: 'na', nameTr: 'Sodyum', unit: 'mmol/L' },
  { code: 'k', nameTr: 'Potasyum', unit: 'mmol/L' },
  { code: 'cl', nameTr: 'Klorür', unit: 'mmol/L' },
  { code: 'hco3', nameTr: 'Bikarbonat', unit: 'mmol/L' },
  { code: 'ca', nameTr: 'Kalsiyum', unit: 'mg/dL' },
  { code: 'phos', nameTr: 'Fosfor', unit: 'mg/dL' },
  { code: 'iron', nameTr: 'Demir', unit: 'ug/dL' },
  { code: 'osm', nameTr: 'Osmolalite', unit: 'mOsm/kg' },
  { code: 'hba1c', nameTr: 'HbA1c', unit: '%' },
  { code: 'tchol', nameTr: 'Total kolesterol', unit: 'mg/dL' },
  { code: 'hdl', nameTr: 'HDL kolesterol', unit: 'mg/dL' },
  { code: 'egfr', nameTr: 'eGFR (CKD-EPI 2021)', unit: 'mL/dk/1.73m2' },
];

interface CsvRangeRow {
  code: string;
  sex: Sex | null;
  ageMin: number | null;
  ageMax: number | null;
  low: number | null;
  high: number | null;
  criticalLow: number | null;
  criticalHigh: number | null;
}

function parseReferenceRangesCsv(): CsvRangeRow[] {
  const csvPath = path.resolve(__dirname, '../../model/src/reference_ranges.csv');
  const lines = fs.readFileSync(csvPath, 'utf-8').trim().split(/\r?\n/);
  const rows: CsvRangeRow[] = [];
  const header = lines[0].split(',').map((h) => h.trim());
  const col = (name: string) => {
    const idx = header.indexOf(name);
    if (idx < 0) throw new Error(`reference_ranges.csv: "${name}" sütunu yok`);
    return idx;
  };
  const [iCode, iSex, iAgeMin, iAgeMax, iLow, iHigh, iCl, iCh] = [
    'code', 'sex', 'age_min', 'age_max', 'low', 'high', 'critical_low', 'critical_high',
  ].map(col);
  for (let i = 1; i < lines.length; i += 1) {
    const cells = lines[i].split(',');
    const code = cells[iCode];
    if (!code) continue;
    const sexRaw = cells[iSex];
    const [low, high, critLow, critHigh] = [cells[iLow], cells[iHigh], cells[iCl], cells[iCh]];
    const toNum = (s?: string) => (s && s.trim() !== '' ? Number(s) : null);
    rows.push({
      code: code.trim(),
      sex: sexRaw === 'M' ? Sex.MALE : sexRaw === 'F' ? Sex.FEMALE : null,
      ageMin: toNum(cells[iAgeMin]),
      ageMax: toNum(cells[iAgeMax]),
      low: toNum(low),
      high: toNum(high),
      criticalLow: toNum(critLow),
      criticalHigh: toNum(critHigh),
    });
  }
  return rows;
}

function baseCoreLabs(sex: Sex): Record<string, number> {
  return {
    hgb: sex === Sex.FEMALE ? 13.4 : 15.1,
    hct: sex === Sex.FEMALE ? 40.2 : 45.0,
    rbc: sex === Sex.FEMALE ? 4.5 : 5.0,
    wbc: 6.8,
    plt: 245,
    mcv: 89.0,
    rdw: 12.8,
    crea: sex === Sex.FEMALE ? 0.78 : 0.94,
    bun: 13.0,
    glu: 94.0,
    hba1c: 5.2,
    alt: 19.0,
    ast: 21.0,
    alp: 72.0,
    ggt: 22.0,
    tbil: 0.6,
    na: 140.0,
    k: 4.2,
    ca: 9.4,
    alb: 4.3,
    tchol: 178.0,
    hdl: sex === Sex.FEMALE ? 56.0 : 48.0,
    tg: 112.0,
  };
}

interface SyntheticCaseSpec {
  protocolNo: string;
  birthYear: number;
  sex: Sex;
  phoneMasked: string;
  labs: Record<string, number>;
  preDecide?: boolean;
}

const SYNTHETIC_CASES: SyntheticCaseSpec[] = [
  {
    protocolNo: 'AKY-2026-0001',
    birthYear: 1994,
    sex: Sex.MALE,
    phoneMasked: '05** *** 11 01',
    labs: baseCoreLabs(Sex.MALE),
  },
  {
    protocolNo: 'AKY-2026-0002',
    birthYear: 1986,
    sex: Sex.FEMALE,
    phoneMasked: '05** *** 11 02',
    labs: { ...baseCoreLabs(Sex.FEMALE), hgb: 9.2, hct: 29.0, rbc: 3.7, mcv: 70.0, mch: 23.5, mchc: 30.8, rdw: 17.8, iron: 26 },
  },
  {
    protocolNo: 'AKY-2026-0003',
    birthYear: 1969,
    sex: Sex.MALE,
    phoneMasked: '05** *** 11 03',
    labs: { ...baseCoreLabs(Sex.MALE), hba1c: 8.9, glu: 218, tg: 215, hdl: 38 },
  },
  {
    protocolNo: 'AKY-2026-0004',
    birthYear: 1962,
    sex: Sex.MALE,
    phoneMasked: '05** *** 11 04',
    labs: { ...baseCoreLabs(Sex.MALE), crea: 2.9, bun: 48, k: 5.3, hgb: 11.1, hct: 33.5, ua: 8.2 },
  },
  {
    protocolNo: 'AKY-2026-0005',
    birthYear: 1978,
    sex: Sex.MALE,
    phoneMasked: '05** *** 11 05',
    labs: { ...baseCoreLabs(Sex.MALE), alt: 145, ast: 112, ggt: 185, alp: 155, tbil: 1.9, alb: 3.3 },
  },
  {
    protocolNo: 'AKY-2026-0006',
    birthYear: 1958,
    sex: Sex.MALE,
    phoneMasked: '05** *** 11 06',
    labs: { ...baseCoreLabs(Sex.MALE), hba1c: 6.3, glu: 132, tchol: 238, hdl: 34, tg: 240, crea: 1.32, ua: 7.4 },
  },
  {
    protocolNo: 'AKY-2026-0007',
    birthYear: 1989,
    sex: Sex.FEMALE,
    phoneMasked: '05** *** 11 07',
    labs: { ...baseCoreLabs(Sex.FEMALE), hgb: 6.1, hct: 19.2, mcv: 66.0, rdw: 19.4, iron: 18 },
  },
  {
    protocolNo: 'AKY-2026-0008',
    birthYear: 1981,
    sex: Sex.FEMALE,
    phoneMasked: '05** *** 11 08',
    labs: { hgb: 11.8, mcv: 79.0, glu: 105.0, crea: 0.9 },
  },
  {
    protocolNo: 'AKY-2026-0009',
    birthYear: 1973,
    sex: Sex.MALE,
    phoneMasked: '05** *** 11 09',
    labs: { ...baseCoreLabs(Sex.MALE), hba1c: 7.6, glu: 168, crea: 1.48, bun: 26 },
    preDecide: true,
  },
];

// Denetim kayıtları uygulamadaki ile aynı kodla (hash zinciri + kilit) yazılır.
const auditService = new AuditService(prisma as unknown as PrismaService);

async function appendAuditSeed(
  action: string,
  entityType: string,
  entityId: string,
  payload: Record<string, unknown>,
  actorId: string | null,
) {
  await auditService.append({ actorId, action, entityType, entityId, payload });
}

async function main() {
  // 1) Uzmanlıklar
  const specMap = new Map<string, number>();
  for (const s of SPECIALTIES) {
    const rec = await prisma.specialty.upsert({
      where: { code: s.code },
      update: { nameTr: s.nameTr, isReferral: s.isReferral, isCritical: s.isCritical, isActive: s.isActive },
      create: s,
    });
    specMap.set(rec.code, rec.id);
  }

  // 2) Tahliller ve Referans Aralıkları
  const csvRanges = parseReferenceRangesCsv();
  // Birim tablosu (model/src/unit_conversions.csv) ile katalog aynı standart birimi kullanmalı
  for (const lt of LAB_TESTS) {
    if (standardUnit(lt.code) !== lt.unit) {
      throw new Error(`unit_conversions.csv: '${lt.code}' standart birimi '${lt.unit}' olmalı.`);
    }
  }
  const labMap = new Map<string, { id: number; ranges: CsvRangeRow[] }>();
  for (const lt of LAB_TESTS) {
    const rec = await prisma.labTest.upsert({
      where: { code: lt.code },
      update: { nameTr: lt.nameTr, unit: lt.unit, requiredCore: REQUIRED_CORE.has(lt.code) },
      create: { code: lt.code, nameTr: lt.nameTr, unit: lt.unit, requiredCore: REQUIRED_CORE.has(lt.code) },
    });
    const rangesForTest = csvRanges.filter((r) => r.code === lt.code);
    // Referans aralıkları her seed'de CSV ile eşitlenir (yeni yaşa özel satırlar mevcut veritabanına da gelir).
    await prisma.referenceRange.deleteMany({ where: { labTestId: rec.id } });
    if (rangesForTest.length > 0) {
      await prisma.referenceRange.createMany({
        data: rangesForTest.map((r) => ({
          labTestId: rec.id,
          sex: r.sex,
          ageMin: r.ageMin,
          ageMax: r.ageMax,
          low: r.low,
          high: r.high,
          criticalLow: r.criticalLow,
          criticalHigh: r.criticalHigh,
        })),
      });
    }
    labMap.set(lt.code, { id: rec.id, ranges: rangesForTest });
  }

  // 3) Kullanıcılar
  const physHash = await bcrypt.hash('Hekim123!', 10);
  const adminHash = await bcrypt.hash('Admin123!', 10);

  const drAyse = await prisma.user.upsert({
    where: { email: 'hekim@akykds.local' },
    update: {},
    create: { email: 'hekim@akykds.local', passwordHash: physHash, fullName: 'Dr. Ayşe Yılmaz', role: Role.PHYSICIAN },
  });
  const drMehmet = await prisma.user.upsert({
    where: { email: 'hekim2@akykds.local' },
    update: {},
    create: { email: 'hekim2@akykds.local', passwordHash: physHash, fullName: 'Dr. Mehmet Demir', role: Role.PHYSICIAN },
  });
  await prisma.user.upsert({
    where: { email: 'yonetici@akykds.local' },
    update: {},
    create: { email: 'yonetici@akykds.local', passwordHash: adminHash, fullName: 'Sistem Yöneticisi', role: Role.ADMIN },
  });

  // 4) Sentetik Hastalar ve Vakalar
  const refYear = 2026;
  const physicianRotation = [drAyse.id, drMehmet.id];
  for (const [caseIndex, spec] of SYNTHETIC_CASES.entries()) {
    const existingPatient = await prisma.patient.findUnique({ where: { protocolNo: spec.protocolNo } });
    if (existingPatient) continue;

    const ageAtCase = refYear - spec.birthYear;
    const labsWithEgfr = { ...spec.labs };
    if (labsWithEgfr.egfr == null && labsWithEgfr.crea != null) {
      labsWithEgfr.egfr = computeEgfrCkdEpi2021(labsWithEgfr.crea, ageAtCase, spec.sex);
    }

    const patient = await prisma.patient.create({
      data: {
        protocolNo: spec.protocolNo,
        birthYear: spec.birthYear,
        sex: spec.sex,
        phoneMasked: spec.phoneMasked,
        isSynthetic: true,
      },
    });

    const labResultsData = Object.entries(labsWithEgfr)
      .filter(([code]) => labMap.has(code))
      .map(([code, value]) => {
        const meta = labMap.get(code)!;
        const rng = pickReferenceRange(meta.ranges, spec.sex, ageAtCase);
        return {
          labTestId: meta.id,
          value,
          unit: LAB_TESTS.find((t) => t.code === code)!.unit,
          flag: evaluateLabFlag(value, rng),
        };
      });

    const labCase = await prisma.labCase.create({
      data: {
        patientId: patient.id,
        collectedAt: new Date(),
        ageAtCase,
        status: spec.preDecide ? CaseStatus.DECIDED : CaseStatus.PENDING_PREDICTION,
        // Demo: vakalar iki hekime sırayla dağıtılır; önceden karar verilmiş vaka kararı veren hekime aittir.
        assignedPhysicianId: spec.preDecide ? drAyse.id : physicianRotation[caseIndex % physicianRotation.length],
        results: { create: labResultsData },
      },
    });

    if (spec.preDecide) {
      const nephId = specMap.get('NEPHROLOGY')!;
      const endoId = specMap.get('ENDOCRINOLOGY')!;
      const noRefId = specMap.get('NO_REFERRAL')!;

      const pred = await prisma.prediction.create({
        data: {
          caseId: labCase.id,
          modelVersion: 'xgb-nhanes-v2.0',
          status: PredictionStatus.MANUAL_REVIEW,
          topConfidence: 0.44,
          threshold: 0.3,
          allNormalByRule: false,
          criticalAlerts: [{ specialty: 'NEPHROLOGY', probability: 0.24, prior: 0.015906, lift: 15.09 }],
          warnings: ['critical_specialty_alert'],
          disclaimer: 'SHAP modelin neyi kullandığını gösterir; nedensellik kanıtlamaz.',
          rawResponse: { seeded: true },
          items: {
            create: [
              { rank: 1, specialtyId: endoId, probability: 0.44, lift: 6.68 },
              { rank: 2, specialtyId: nephId, probability: 0.24, lift: 15.09 },
              { rank: 3, specialtyId: noRefId, probability: 0.22, lift: 0.29 },
            ],
          },
          explanations: {
            create: [
              {
                rank: 1,
                featureCode: 'hba1c',
                featureValue: 7.6,
                shapValue: 1.48,
                text: 'HbA1c referans aralığının üzerinde (7,6 %; referans 4–5,6). Bu değer Endokrinoloji önerisini en çok destekleyen etkendir.',
              },
              {
                rank: 2,
                featureCode: 'crea',
                featureValue: 1.48,
                shapValue: 0.62,
                text: 'Kreatinin referans aralığının üzerinde (1,48 mg/dL; referans 0,74–1,35). Bu değer Endokrinoloji önerisini en çok destekleyen ikinci etkendir.',
              },
            ],
          },
        },
      });
      await appendAuditSeed('PREDICTION_CREATED', 'Prediction', pred.id, { caseId: labCase.id, seeded: true }, null);

      const decision = await prisma.physicianDecision.create({
        data: {
          caseId: labCase.id,
          physicianId: drAyse.id,
          type: DecisionType.APPROVE,
          selectedSpecialtyId: nephId,
          selectedRank: 2,
          reason: DecisionReason.CLINICAL_JUDGEMENT,
          note: 'eGFR düşüşü nedeniyle Nefroloji konsültasyonu önceliklendirildi.',
          timeToDecisionMs: 14200,
        },
      });
      await appendAuditSeed(
        'DECISION_APPROVE',
        'PhysicianDecision',
        decision.id,
        { caseId: labCase.id, specialty: 'NEPHROLOGY', reason: DecisionReason.CLINICAL_JUDGEMENT },
        drAyse.id,
      );

      const notif = await prisma.notification.create({
        data: {
          decisionId: decision.id,
          patientId: patient.id,
          channel: NotificationChannel.SMS_SIMULATED,
          template: NotificationTemplate.REFERRAL,
          message: 'Hekiminizin önerisiyle Nefroloji için randevu almanız önerilir.',
        },
      });
      await appendAuditSeed(
        'SMS_SIMULATED',
        'Notification',
        notif.id,
        { decisionId: decision.id, template: NotificationTemplate.REFERRAL },
        drAyse.id,
      );
    }
  }

  console.log('Seed tamamlandı: 7 uzmanlık, 47 tahlil, 3 kullanıcı, 9 sentetik vaka.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
