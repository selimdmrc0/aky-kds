/**
 * e-Nabız "Tahlil Sonuçları" düzenini taklit eden SAHTE PDF'ler üretir (test verisi).
 * Gerçek hasta verisi içermez. Yeniden üretmek için:
 *   npx tsx test/fixtures/generate-enabiz-fixtures.ts
 * (DejaVuSans yazı tipi gerekir: /usr/share/fonts/truetype/dejavu/DejaVuSans.ttf)
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import PDFDocument from 'pdfkit';

const FONT = process.env.FIXTURE_FONT ?? '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
const X = { date: 44, time: 57, name: 121, value: 328, unit: 411, ref: 494 };
const PAGE_H = 842;

type Row =
  | { kind: 'date'; date: string; group?: string }
  | { kind: 'lab'; name: string; value: string; unit?: string; ref?: string; unitCont?: string; nameCont?: string; refBelow?: string };

function render(file: string, rows: Row[], header: { sex: string; birth: string; date: string }) {
  const doc = new PDFDocument({ size: 'A4', margin: 0 });
  doc.pipe(fs.createWriteStream(file));
  doc.font(FONT).fontSize(8);
  // pdfkit y aşağı doğru artar; PDF koordinatına çevirmek için PAGE_H - y
  const at = (x: number, yPdf: number, s: string) => doc.text(s, x, PAGE_H - yPdf, { lineBreak: false });
  let page = 1;
  let y = 0;
  const pageHeader = () => {
    at(223, 785, 'T.C.SAĞLIK BAKANLIĞI');
    at(212, 772, 'Sağlık Bilgi Sistemleri Genel Müdürlüğü');
    if (page === 1) {
      at(28, 723, 'Adı/Soyadı:');
      at(98, 723, 'ÖRNEK HASTA');
      at(482, 723, 'Cinsiyet:');
      at(535, 723, header.sex);
      at(28, 707, 'Tarih:');
      at(63, 707, header.date);
      at(440, 707, 'Doğum Tarihi:');
      at(500, 707, header.birth);
      at(28, 692, 'Sağlık Tesisi:');
      at(102, 692, 'ÖRNEK DEVLET HASTANESİ');
    }
    const top = page === 1 ? 666 : 718;
    at(X.unit, top, 'Sonuç');
    at(X.ref, top, 'Referans');
    at(56, top - 8, 'Tarih');
    at(X.name, top - 8, 'Tahlil');
    at(X.value, top - 8, 'Sonuç');
    at(X.unit, top - 16, 'Birimi');
    at(X.ref, top - 16, 'Değeri');
    y = top - 38;
  };
  const footer = () => {
    at(28, 64, 'enabiz.gov.tr');
    at(28, 54, '0 850 000 00 00');
    at(278, 30, `Sayfa ${page}`);
  };
  pageHeader();
  for (const r of rows) {
    if (y < 120) {
      footer();
      doc.addPage();
      page++;
      pageHeader();
    }
    if (r.kind === 'date') {
      at(X.date, y, r.date);
      if (r.group) at(X.name, y, r.group);
      at(X.time, y - 12, '08:30');
      y -= 34;
      continue;
    }
    at(X.name, y, r.name);
    at(X.value, y, r.value);
    if (r.unit) at(X.unit, y, r.unit);
    if (r.ref) at(X.ref, y, r.ref);
    if (r.unitCont) at(X.unit, y - 12, r.unitCont);
    if (r.nameCont) at(X.name, y - 12, r.nameCont);
    if (r.refBelow) at(38, y - 20, r.refBelow);
    y -= r.refBelow ? 42 : 22;
  }
  footer();
  doc.end();
}

const outDir = __dirname;

render(
  path.join(outDir, 'enabiz-ornek.pdf'),
  [
    { kind: 'date', date: '10.03.2026' },
    { kind: 'lab', name: 'ALT', value: '24', unit: 'U/L', ref: '0-50' },
    { kind: 'lab', name: 'Amilaz', value: '70', unit: 'U/L', ref: '28-100' },
    { kind: 'lab', name: 'Glukoz', value: '5,5', unit: 'mmol/L', ref: '3,9-5,8' },
    { kind: 'lab', name: 'Kreatinin', value: '88,4', unit: 'µmol/L', ref: '62-106' },
    { kind: 'lab', name: 'Üre', value: '32,1', unit: 'mg/dL', ref: '17-43' },
    { kind: 'lab', name: 'Kalsiyum', value: '9.4', unit: 'mg/dl', ref: '8.6-10' },
    { kind: 'lab', name: 'Potasyum', value: '4,2', unit: 'mmol/L', ref: '3.5-5.5' },
    { kind: 'lab', name: 'SODYUM (NA)', value: '140', unit: 'mmol/L', ref: '136 - 145' },
    { kind: 'lab', name: 't GFH (CKD-EPI formülü ile)', value: '95,1', unit: 'mL/dk/', unitCont: '1,73m^2', ref: '90-200' },
    { kind: 'lab', name: 'ACTH (ADRENOKORTİKOTROPİK', value: '20.1', unit: 'pg/mL', ref: '7,2 - 63,3', nameCont: 'HORMON)' },
    { kind: 'lab', name: 'TSH', value: '<0,01', unit: 'mIU/L', ref: '0.27-4.2' },
    { kind: 'date', date: '10.03.2026', group: 'TAM KAN SAYIMI (HEMOGRAM) (TAM KAN)' },
    { kind: 'lab', name: 'HGB', value: '13,9', unit: 'g/dL', ref: '13,5-17,5' },
    { kind: 'lab', name: 'HCT', value: '41,2', unit: '%', ref: '40-52' },
    { kind: 'lab', name: 'MCV', value: '88,0', unit: 'fL', ref: '80-100' },
    { kind: 'lab', name: 'NEUT%', value: '58,3', unit: '%', ref: '40-74' },
    { kind: 'lab', name: 'NEUT#', value: '3,61', unit: 'x10^9 /L', ref: '2-7' },
    { kind: 'lab', name: 'PLT', value: '245', unit: 'x1000/', unitCont: 'mikrolt', ref: '150 - 400' },
    { kind: 'lab', name: 'WBC', value: '6,2', unit: '10^3/μL', ref: '4-10' },
    { kind: 'lab', name: 'RDW-SD', value: '41', unit: 'fL', ref: '35-56' },
    { kind: 'date', date: '10.03.2026', group: 'Glikolize Hemoglobin (Hb A1c), Hplc Yöntemi Ile' },
    { kind: 'lab', name: '%Hb A1c (NGSP)', value: '5,4', unit: '%', ref: '4-6' },
    { kind: 'lab', name: 'Hb', value: '13,20', ref: '-' },
    { kind: 'date', date: '10.03.2026', group: 'TAM İDRAR ANALİZİ (STRİP+MİKROSKOPİ)' },
    { kind: 'lab', name: 'Glukoz', value: 'neg', unit: '-', ref: '-1+' },
    { kind: 'lab', name: 'Lökosit (WBC)', value: '2', unit: 'HPF', ref: '0-5' },
    { kind: 'lab', name: 'pH', value: '6.0', ref: 'N(5 - 8)' },
    { kind: 'date', date: '10.03.2026' },
    { kind: 'lab', name: 'Total Kolesterol', value: '182', unit: 'mg/dL', refBelow: 'N(0 - 200)' },
    { kind: 'lab', name: 'MCHC', value: '33,1', unit: '%', refBelow: 'N(32 - 36)' },
  ],
  { sex: 'Kadın', birth: '15.06.1980', date: '10.03.2026' },
);

// Metin içermeyen (taranmış belge benzeri) PDF: yalnızca çizim
const scan = new PDFDocument({ size: 'A4' });
scan.pipe(fs.createWriteStream(path.join(outDir, 'taranmis-ornek.pdf')));
scan.rect(50, 50, 300, 200).fill('#999999');
scan.end();
