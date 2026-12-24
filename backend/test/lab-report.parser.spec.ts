import * as fs from 'node:fs';
import * as path from 'node:path';
import { matchLabName } from '../src/public/lab-names';
import { ageAt, extractPdfLines, parseDecimal, parseEnabizLines, parseLabCsv } from '../src/public/lab-report.parser';

const fixture = (name: string) => new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures', name)));

describe('tahlil adı eşleme', () => {
  it.each([
    ['Kan Üre Nitrojen (BUN)', 'bun'],
    ['KREATİNİN', 'crea'],
    ['SODYUM (NA)', 'na'],
    ['t GFH (CKD-EPI formülü ile)', 'egfr'],
    ['%Hb A1c (NGSP)', 'hba1c'],
    ['NEUT%', 'neu_pct'],
    ['LY#', 'lym_abs'],
    ['Nötrofil %', 'neu_pct'],
    ['RDW-CV', 'rdw'],
    ['TOTAL BİLİRUBİN', 'tbil'],
    ['TRİGLİSERİD', 'tg'],
    ['Alkalen Fosfataz', 'alp'],
  ])('%s -> %s', (name, code) => {
    expect(matchLabName(name)?.code).toBe(code);
  });

  it('üreyi BUN olarak işaretler, bilinmeyenleri eşlemez', () => {
    expect(matchLabName('ÜRE')).toEqual({ code: 'bun', isUrea: true });
    expect(matchLabName('Hb')).toBeNull();
    expect(matchLabName('RDW-SD')).toBeNull();
    expect(matchLabName('Ferritin')).toBeNull();
  });
});

describe('sayı ve yaş', () => {
  it('virgül ve nokta ondalığı okur', () => {
    expect(parseDecimal('3,65')).toBe(3.65);
    expect(parseDecimal('3.42')).toBe(3.42);
    expect(parseDecimal('1.234,5')).toBe(1234.5);
    expect(parseDecimal('<0,01')).toBeNull();
    expect(parseDecimal('neg')).toBeNull();
  });

  it('doğum gününe göre tam yaş', () => {
    expect(ageAt(new Date(1980, 5, 15), new Date(2026, 2, 10))).toBe(45);
    expect(ageAt(new Date(1980, 5, 15), new Date(2026, 5, 15))).toBe(46);
  });
});

describe('CSV okuyucu', () => {
  it('virgül ayraçlı şablonu okur', () => {
    const r = parseLabCsv('tahlil,deger,birim\nhgb,13.5,g/dL\nKreatinin,88.4,µmol/L\nFerritin,40,ng/mL\n');
    expect(r.labs.map((l) => l.code)).toEqual(['hgb', 'crea']);
    expect(r.labs[1]).toMatchObject({ value: 88.4, unit: 'µmol/L', unitRecognized: true });
    expect(r.skipped[0].sourceName).toBe('Ferritin');
  });

  it('Türkçe Excel (noktalı virgül, ondalık virgül) ve yaş/cinsiyet satırlarını okur', () => {
    const r = parseLabCsv('\uFEFFTahlil;Değer;Birim\nYaş;54;\nCinsiyet;Kadın;\nHemoglobin;9,8;g/dL\nGlukoz;6,1;mmol/L\nWBC;7,2;bilinmez\n');
    expect(r.age).toBe(54);
    expect(r.sex).toBe('FEMALE');
    expect(r.labs.find((l) => l.code === 'hgb')?.value).toBe(9.8);
    expect(r.labs.find((l) => l.code === 'wbc')?.unitRecognized).toBe(false);
  });
});

describe('e-Nabız PDF okuyucu (sahte örnek)', () => {
  let report: ReturnType<typeof parseEnabizLines>;
  beforeAll(async () => {
    report = parseEnabizLines(await extractPdfLines(fixture('enabiz-ornek.pdf')));
  });
  const lab = (code: string) => report.labs.find((l) => l.code === code);

  it('başlıktan cinsiyeti ve rapor tarihindeki yaşı okur', () => {
    expect(report.sex).toBe('FEMALE');
    expect(report.age).toBe(45);
  });

  it('değerleri ve birimleri doğru okur', () => {
    expect(lab('glu')).toMatchObject({ value: 5.5, unit: 'mmol/L' });
    expect(lab('crea')).toMatchObject({ value: 88.4, unit: 'µmol/L' });
    expect(lab('ca')).toMatchObject({ value: 9.4, unit: 'mg/dL' });
    expect(lab('hgb')).toMatchObject({ value: 13.9, unit: 'g/dL' });
    expect(lab('neu_abs')).toMatchObject({ value: 3.61, unit: '10^9/L' });
    expect(lab('wbc')).toMatchObject({ value: 6.2, unit: '10^3/uL' });
  });

  it('alt satıra taşan birimleri birleştirir', () => {
    expect(lab('egfr')).toMatchObject({ value: 95.1, unit: 'mL/dk/1.73m2', unitRecognized: true });
    expect(lab('plt')).toMatchObject({ value: 245, unit: '10^3/uL', unitRecognized: true });
  });

  it('üreyi BUN birimine, HbA1c grubunu yalnızca HbA1c olarak alır', () => {
    expect(lab('bun')).toMatchObject({ value: 32.1, unit: 'mg/dL üre' });
    expect(lab('hba1c')).toMatchObject({ value: 5.4, unit: '%' });
    expect(report.labs.filter((l) => l.code === 'hgb')).toHaveLength(1);
  });

  it('idrar tahlilini, sayısal olmayanları ve modelde olmayanları atlar', () => {
    const skipped = report.skipped.map((s) => s.sourceName);
    expect(skipped).toEqual(expect.arrayContaining(['Amilaz', 'TSH', 'RDW-SD', 'Lökosit (WBC)', 'pH']));
    expect(skipped).toContain('ACTH (ADRENOKORTİKOTROPİK HORMON)');
    expect(report.labs.find((l) => l.sourceName.includes('Sayfa'))).toBeUndefined();
    // idrar glukozu kan glukozunun yerine geçmemeli
    expect(lab('glu')?.value).toBe(5.5);
  });

  it('referansı alt satırda olan satırları da okur', () => {
    expect(lab('tchol')).toMatchObject({ value: 182 });
    expect(lab('mchc')).toMatchObject({ value: 33.1, unit: '%', unitRecognized: true });
  });

  it('ad soyad ve tesis bilgisini döndürmez', () => {
    const json = JSON.stringify(report);
    expect(json).not.toContain('ÖRNEK HASTA');
    expect(json).not.toContain('HASTANESİ');
  });

  it('metin içermeyen PDF boş satır döner', async () => {
    expect(await extractPdfLines(fixture('taranmis-ornek.pdf'))).toHaveLength(0);
  });
});
