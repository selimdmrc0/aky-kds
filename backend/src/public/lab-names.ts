/**
 * Laboratuvar raporlarındaki tahlil adlarını model koduna eşler.
 *
 * Anahtarlar `normalizeLabName` ile normalleştirilmiş yazımlardır (büyük harf, Türkçe
 * karakterler sadeleştirilmiş, boşluklar tekleştirilmiş). e-Nabız çıktılarında görülen
 * yazımlar ve yaygın eşanlamlılar eklenmiştir.
 */

const SYNONYMS: Record<string, string[]> = {
  wbc: ['WBC', 'LOKOSIT', 'LOKOSIT (WBC)', 'LOKOSIT SAYISI', 'BEYAZ KURE', 'WHITE BLOOD CELL'],
  lym_pct: ['LYMPH%', 'LYM%', 'LY%', 'LENFOSIT %', 'LENFOSIT%', 'LENFOSIT YUZDESI'],
  mono_pct: ['MONO%', 'MO%', 'MON%', 'MONOSIT %', 'MONOSIT%'],
  neu_pct: ['NEUT%', 'NEU%', 'NE%', 'NOTROFIL %', 'NOTROFIL%', 'NOTROFIL YUZDESI'],
  eos_pct: ['EO%', 'EOS%', 'EOZINOFIL %', 'EOZINOFIL%'],
  baso_pct: ['BASO%', 'BA%', 'BAS%', 'BAZOFIL %', 'BAZOFIL%'],
  lym_abs: ['LYMPH#', 'LYM#', 'LY#', 'LENFOSIT #', 'LENFOSIT#', 'LENFOSIT SAYISI'],
  mono_abs: ['MONO#', 'MO#', 'MON#', 'MONOSIT #', 'MONOSIT#'],
  neu_abs: ['NEUT#', 'NEU#', 'NE#', 'NOTROFIL #', 'NOTROFIL#', 'NOTROFIL SAYISI'],
  eos_abs: ['EO#', 'EOS#', 'EOZINOFIL #', 'EOZINOFIL#'],
  baso_abs: ['BASO#', 'BA#', 'BAS#', 'BAZOFIL #', 'BAZOFIL#'],
  rbc: ['RBC', 'ERITROSIT', 'ERITROSIT (RBC)', 'ERITROSIT SAYISI', 'KIRMIZI KURE'],
  hgb: ['HGB', 'HEMOGLOBIN', 'HEMOGLOBIN (HGB)', 'HB (HEMOGLOBIN)'],
  hct: ['HCT', 'HEMATOKRIT', 'HEMATOKRIT (HCT)'],
  mcv: ['MCV'],
  mch: ['MCH'],
  mchc: ['MCHC'],
  rdw: ['RDW', 'RDW-CV', 'RDW CV'],
  plt: ['PLT', 'TROMBOSIT', 'TROMBOSIT (PLT)', 'TROMBOSIT SAYISI'],
  mpv: ['MPV'],
  alt: ['ALT', 'ALT (SGPT)', 'SGPT', 'ALANIN AMINOTRANSFERAZ', 'ALANIN AMINOTRANSFERAZ (ALT)'],
  ast: ['AST', 'AST (SGOT)', 'SGOT', 'ASPARTAT AMINOTRANSFERAZ', 'ASPARTAT AMINOTRANSFERAZ (AST)'],
  alp: ['ALP', 'ALKALEN FOSFATAZ', 'ALKALIN FOSFATAZ', 'ALKALEN FOSFATAZ (ALP)'],
  ggt: ['GGT', 'GAMA GLUTAMIL TRANSFERAZ', 'GAMMA GLUTAMIL TRANSFERAZ', 'GAMMA GT', 'GGT (GAMA GLUTAMIL TRANSFERAZ)'],
  ldh: ['LDH', 'LAKTAT DEHIDROGENAZ', 'LAKTIK DEHIDROGENAZ'],
  ck: ['CK', 'CPK', 'KREATIN KINAZ', 'KREATIN KINAZ (CK)', 'KREATIN FOSFOKINAZ'],
  tbil: ['TOTAL BILIRUBIN', 'BILIRUBIN TOTAL', 'BILIRUBIN (TOTAL)', 'T.BILIRUBIN', 'T. BILIRUBIN', 'TBIL'],
  alb: ['ALBUMIN', 'ALBUMIN (SERUM)'],
  glob: ['GLOBULIN'],
  tp: ['TOTAL PROTEIN', 'PROTEIN TOTAL', 'PROTEIN (TOTAL)', 'T.PROTEIN'],
  bun: ['BUN', 'KAN URE NITROJEN (BUN)', 'KAN URE NITROJENI', 'KAN URE AZOTU', 'KAN URE AZOTU (BUN)'],
  crea: ['KREATININ', 'KREATININ (SERUM)', 'CREATININE'],
  ua: ['URIK ASIT', 'URIK ASIT (SERUM)'],
  glu: ['GLUKOZ', 'GLUKOZ (ACLIK)', 'ACLIK KAN SEKERI', 'ACLIK GLUKOZ', 'GLUKOZ (SERUM)', 'GLUCOSE'],
  tg: ['TRIGLISERID', 'TRIGLISERIT', 'TRIGLISERIDLER'],
  na: ['SODYUM', 'SODYUM (NA)', 'NA'],
  k: ['POTASYUM', 'POTASYUM (K)', 'K'],
  cl: ['KLOR', 'KLORUR', 'KLOR (CL)', 'KLORUR (CL)', 'CL'],
  hco3: ['BIKARBONAT', 'HCO3', 'BIKARBONAT (HCO3)'],
  ca: ['KALSIYUM', 'KALSIYUM (CA)', 'CA'],
  phos: ['FOSFOR', 'FOSFOR (P)', 'INORGANIK FOSFOR', 'FOSFAT'],
  iron: ['DEMIR', 'DEMIR (FE)', 'SERUM DEMIRI', 'FE'],
  osm: ['OSMOLALITE', 'SERUM OSMOLALITESI'],
  hba1c: ['HBA1C', '%HB A1C (NGSP)', 'HB A1C', 'HB A1C (NGSP)', 'HEMOGLOBIN A1C', 'GLIKOLIZE HEMOGLOBIN', 'GLIKOZILE HEMOGLOBIN'],
  tchol: ['TOTAL KOLESTEROL', 'KOLESTEROL', 'KOLESTEROL (TOTAL)', 'KOLESTEROL TOTAL'],
  hdl: ['HDL KOLESTEROL', 'HDL', 'HDL-KOLESTEROL', 'HDL-C'],
  egfr: [
    'T GFH (CKD-EPI FORMULU ILE)',
    'EGFR',
    'GFR',
    'TAHMINI GFR',
    'GLOMERULER FILTRASYON HIZI (CKD-EPI)',
    'GLOMERULER FILTRASYON HIZI',
  ],
};

/** Üre (urea) BUN değildir; birimiyle birlikte BUN'a çevrilir. */
const UREA_NAMES = ['URE', 'UREA', 'URE (SERUM)', 'SERUM URE'];

export function normalizeLabName(raw: string): string {
  return raw
    .replace(/İ/g, 'I')
    .replace(/ı/g, 'i')
    .toLocaleUpperCase('tr-TR')
    .replace(/İ/g, 'I')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*%\s*/g, '%')
    .replace(/\s*#\s*/g, '#')
    .replace(/^(.*\S)%$/, '$1%')
    .trim();
}

const NAME_TO_CODE = new Map<string, string>();
for (const [code, names] of Object.entries(SYNONYMS)) {
  for (const n of names) NAME_TO_CODE.set(normalizeLabName(n), code);
  NAME_TO_CODE.set(normalizeLabName(code), code);
}
const UREA_KEYS = new Set(UREA_NAMES.map(normalizeLabName));

export interface NameMatch {
  code: string;
  /** Rapor üreyi (urea) veriyorsa true: birimi "üre" olarak işaretlenir. */
  isUrea: boolean;
}

export function matchLabName(raw: string): NameMatch | null {
  const key = normalizeLabName(raw);
  if (UREA_KEYS.has(key)) return { code: 'bun', isUrea: true };
  const direct = NAME_TO_CODE.get(key) ?? NAME_TO_CODE.get(key.replace(/[%#]/g, (m) => ` ${m}`));
  if (direct) return { code: direct, isUrea: false };
  // Sondaki parantezli açıklamayı at: "KREATININ (SERUM/PLAZMA)" -> "KREATININ"
  const stripped = key.replace(/\s*\([^)]*\)\s*$/, '').trim();
  if (stripped !== key) {
    if (UREA_KEYS.has(stripped)) return { code: 'bun', isUrea: true };
    const c = NAME_TO_CODE.get(stripped);
    if (c) return { code: c, isUrea: false };
  }
  return null;
}
