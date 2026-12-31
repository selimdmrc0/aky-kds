import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as fs from 'node:fs';
import * as path from 'node:path';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Halka açık tahlil yükleme API (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let originalFetch: typeof global.fetch;
  let lastModelBody: any = null;
  let lastModelHeaders: Record<string, string> = {};
  let modelResponse: any;
  const fixture = (name: string) => fs.readFileSync(path.join(__dirname, 'fixtures', name));

  beforeAll(async () => {
    process.env.MODEL_SERVICE_KEY = 'test-servis-anahtari';
    originalFetch = global.fetch;
    global.fetch = jest.fn(async (_url: string, init?: RequestInit) => {
      lastModelBody = JSON.parse(String(init?.body));
      lastModelHeaders = (init?.headers ?? {}) as Record<string, string>;
      return { ok: true, status: 200, json: async () => modelResponse };
    }) as unknown as typeof fetch;

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    delete process.env.MODEL_SERVICE_KEY;
    global.fetch = originalFetch;
    await app.close();
  });

  beforeEach(() => {
    lastModelBody = null;
    modelResponse = {
      model_version: 'xgb-nhanes-v2.0',
      status: 'MANUAL_REVIEW',
      threshold: 0.3,
      top3: [
        { specialty: 'NEPHROLOGY', probability: 0.41, lift: 6.1 },
        { specialty: 'NO_REFERRAL', probability: 0.45, lift: 0.6 },
        { specialty: 'HEMATOLOGY', probability: 0.05, lift: 1.2 },
      ],
      critical_alerts: [],
      rule_check: { all_normal: false, missing_required: ['wbc'], abnormal: [], critical: [{ code: 'crea', flag: 'CRITICAL_HIGH' }] },
      explanations: [
        { rank: 1, feature: 'crea', value: 3.4, shap: 1.1, text: 'Kreatinin referans aralığının kritik düzeyde üzerinde (3,4 mg/dL). Bu değer Nefroloji önerisini en çok destekleyen etkendir.' },
        { rank: 2, feature: 'age', value: 66, shap: 0.4, text: 'Hasta yaşı (66), Nefroloji önerisini en çok destekleyen ikinci etkendir.' },
        { rank: 3, feature: 'hct', value: 45, shap: 0.2, text: 'Hematokrit referans aralığında (45 %). Bu değer Nefroloji önerisini en çok destekleyen üçüncü etkendir.' },
      ],
      disclaimer: 'SHAP modelin neyi kullandığını gösterir; nedensellik kanıtlamaz.',
      warnings: ['few_labs'],
    };
  });

  it('lists lab tests with unit options without login', async () => {
    const res = await request(app.getHttpServer()).get('/api/public/lab-tests').expect(200);
    expect(res.body).toHaveLength(47);
    expect(res.body.find((t: any) => t.code === 'glu').units).toContain('mmol/L');
  });

  it('reads an e-Nabız style PDF and a CSV', async () => {
    const server = app.getHttpServer();
    const pdf = await request(server).post('/api/public/parse').attach('file', fixture('enabiz-ornek.pdf'), 'rapor.pdf').expect(200);
    expect(pdf.body.kind).toBe('pdf');
    expect(pdf.body.sex).toBe('FEMALE');
    expect(pdf.body.age).toBe(45);
    expect(pdf.body.labs.find((l: any) => l.code === 'crea')).toMatchObject({ value: 88.4, unit: 'µmol/L' });

    const csv = await request(server)
      .post('/api/public/parse')
      .attach('file', Buffer.from('tahlil;deger;birim\nHemoglobin;9,8;g/dL\n'), 'degerler.csv')
      .expect(200);
    expect(csv.body.kind).toBe('csv');
    expect(csv.body.labs[0]).toMatchObject({ code: 'hgb', value: 9.8 });
  });

  it('rejects scanned PDFs, other file types and missing files with a clear message', async () => {
    const server = app.getHttpServer();
    const scanned = await request(server).post('/api/public/parse').attach('file', fixture('taranmis-ornek.pdf'), 'tarama.pdf').expect(400);
    expect(scanned.body.message).toMatch(/okunabilir metin yok/);
    // PNG imzası: uzantı .pdf olsa da içerik kontrol edilir
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    await request(server).post('/api/public/parse').attach('file', png, 'sahte.pdf').expect(400);
    await request(server).post('/api/public/parse').expect(400);
  });

  it('rejects files larger than UPLOAD_MAX_BYTES', async () => {
    const big = Buffer.alloc(3 * 1024 * 1024, 0x41);
    await request(app.getHttpServer()).post('/api/public/parse').attach('file', big, 'buyuk.csv').expect(413);
  });

  it('evaluates with unit conversion, returns Top-3 and a critical flag, and writes nothing', async () => {
    const server = app.getHttpServer();
    const before = {
      cases: await prisma.labCase.count(),
      audit: await prisma.auditLog.count(),
      predictions: await prisma.prediction.count(),
    };
    const res = await request(server)
      .post('/api/public/evaluate')
      .send({
        age: 66,
        sex: 'MALE',
        consent: true,
        labs: [
          { code: 'hgb', value: 75, unit: 'g/L' },
          { code: 'crea', value: 300.6, unit: 'µmol/L' },
          { code: 'bun', value: 64.3, unit: 'mg/dL üre' },
        ],
      })
      .expect(200);

    // Model servisine paylaşılan anahtar gönderilir
    expect(lastModelHeaders['X-Service-Key']).toBe('test-servis-anahtari');

    // Modele standart birimde gider, eGFR kreatininden hesaplanır
    const sent = Object.fromEntries(lastModelBody.labs.map((l: any) => [l.code, l]));
    expect(sent.hgb).toEqual({ code: 'hgb', value: 7.5, unit: 'g/dL' });
    expect(sent.crea.value).toBeCloseTo(3.4, 2);
    expect(sent.bun.value).toBeCloseTo(30, 0);
    expect(sent.egfr.unit).toBe('mL/dk/1.73m2');

    expect(res.body.top3.map((t: any) => t.nameTr)).toEqual(['Nefroloji', 'Sevk gerekmiyor', 'Hematoloji']);
    expect(res.body.top3[0].probability).toBe(0.41);
    expect(res.body.hasCriticalValue).toBe(true);
    // yalnızca referans dışı değer gerekçe olarak döner; yaş ve aralık içi değer elenir
    expect(res.body.explanations).toEqual(['Kreatinin referans aralığının kritik düzeyde üzerinde (3,4 mg/dL).']);
    expect(res.body.noReferralMostLikely).toBe(true); // %45 > %41
    expect(res.body.fewLabs).toBe(true);
    // Kritik uyarı değer/tanı içermez: yanıt yalnızca bir bayrak taşır
    expect(JSON.stringify(res.body)).not.toContain('CRITICAL_HIGH');

    expect(await prisma.labCase.count()).toBe(before.cases);
    expect(await prisma.auditLog.count()).toBe(before.audit);
    expect(await prisma.prediction.count()).toBe(before.predictions);
  });

  it('lists every out-of-range value with its possible effects, even if it is not a model reason', async () => {
    const tg = { code: 'tg', value: 1250, low: 0, high: 150, flag: 'CRITICAL_HIGH' };
    modelResponse.rule_check = {
      all_normal: false,
      missing_required: [],
      abnormal: [{ code: 'hgb', value: 9.2, low: 13.5, high: 17.5, flag: 'LOW' }, tg],
      critical: [tg],
    };
    modelResponse.explanations = []; // model bu değerleri neden olarak göstermedi
    const res = await request(app.getHttpServer())
      .post('/api/public/evaluate')
      .send({ age: 50, sex: 'MALE', consent: true, labs: [{ code: 'hgb', value: 9.2 }, { code: 'tg', value: 1250 }] })
      .expect(200);

    expect(res.body.explanations).toEqual([]);
    expect(res.body.outOfRange).toHaveLength(2);
    const [first, second] = res.body.outOfRange;
    expect(first.critical).toBe(true);
    expect(first.labs[0]).toMatchObject({ code: 'tg', value: 1250, unit: 'mg/dL', direction: 'HIGH', critical: true });
    expect(first.text).toContain('karın ağrısı');
    expect(second.critical).toBe(false);
    expect(second.labs[0]).toMatchObject({ code: 'hgb', nameTr: 'Hemoglobin', value: 9.2, low: 13.5, high: 17.5, direction: 'LOW' });
    expect(second.text).toContain('baş dönmesi');
    expect(second.sources[0].url).toContain('medlineplus.gov');
  });

  it('requires consent and valid input', async () => {
    const server = app.getHttpServer();
    const base = { age: 40, sex: 'FEMALE', labs: [{ code: 'hgb', value: 13 }] };
    await request(server).post('/api/public/evaluate').send(base).expect(400);
    await request(server).post('/api/public/evaluate').send({ ...base, consent: false }).expect(400);
    await request(server)
      .post('/api/public/evaluate')
      .send({ ...base, consent: true, labs: [{ code: 'hgb', value: 13, unit: 'mg/dL' }] })
      .expect(400);
    const young = await request(server).post('/api/public/evaluate').send({ ...base, age: 15, consent: true }).expect(200);
    expect(young.body.ageWarning).toBe(true);
  });

  it('hides model errors behind a neutral 503', async () => {
    (global.fetch as jest.Mock).mockImplementationOnce(async () => ({ ok: false, status: 500, text: async () => 'boom' }));
    const res = await request(app.getHttpServer())
      .post('/api/public/evaluate')
      .send({ age: 40, sex: 'FEMALE', consent: true, labs: [{ code: 'hgb', value: 13 }] })
      .expect(503);
    expect(res.body.message).not.toMatch(/hgb|13/);
  });

  it('rate-limits uploads per IP', async () => {
    const server = app.getHttpServer();
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++) {
      const res = await request(server).post('/api/public/parse').attach('file', Buffer.from('hgb,13,g/dL\n'), 'a.csv');
      statuses.push(res.status);
    }
    expect(statuses).toContain(429);
  });
});
