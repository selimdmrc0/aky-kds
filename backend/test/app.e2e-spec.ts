import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DecisionReason, DecisionType, Sex } from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { setupSwagger } from '../src/swagger';

describe('AKY-KDS Clinical API (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let physicianToken: string;
  let physician2Token: string;
  let adminToken: string;
  let originalFetch: typeof global.fetch;

  beforeAll(async () => {
    originalFetch = global.fetch;
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        model_version: 'xgb-nhanes-v2.0',
        status: 'MANUAL_REVIEW',
        threshold: 0.3,
        top3: [
          { specialty: 'HEMATOLOGY', probability: 0.29, lift: 10.22 },
          { specialty: 'NO_REFERRAL', probability: 0.56, lift: 0.74 },
          { specialty: 'PULMONOLOGY', probability: 0.06, lift: 0.85 },
        ],
        critical_alerts: [{ specialty: 'HEMATOLOGY', probability: 0.29, prior: 0.028381, lift: 10.22 }],
        rule_check: { all_normal: false, missing_required: [], abnormal: [], critical: [] },
        explanations: [
          {
            rank: 1,
            feature: 'hgb',
            value: 9.2,
            shap: 1.35,
            text: 'Hemoglobin referans aralığının altında (9,2 g/dL; referans 12–16). Bu değer Hematoloji önerisini en çok destekleyen etkendir.',
          },
        ],
        disclaimer: 'SHAP modelin neyi kullandığını gösterir; nedensellik kanıtlamaz.',
        warnings: ['critical_specialty_alert'],
      }),
    })) as unknown as typeof fetch;

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    setupSwagger(app);
    await app.init();

    prisma = app.get(PrismaService);

    const physLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'hekim@akykds.local', password: 'Hekim123!' })
      .expect(201);
    physicianToken = physLogin.body.accessToken;

    const phys2Login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'hekim2@akykds.local', password: 'Hekim123!' })
      .expect(201);
    physician2Token = phys2Login.body.accessToken;

    const adminLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'yonetici@akykds.local', password: 'Admin123!' })
      .expect(201);
    adminToken = adminLogin.body.accessToken;
  });

  afterAll(async () => {
    global.fetch = originalFetch;
    await app.close();
  });

  it('enforces role guard: PHYSICIAN cannot access /api/admin/stats', async () => {
    await request(app.getHttpServer())
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${physicianToken}`)
      .expect(403);
  });

  it('runs full case -> predict -> decision -> SMS -> double-decision 409 -> audit verify flow', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/api/cases')
      .set('Authorization', `Bearer ${physicianToken}`)
      .send({
        birthYear: 1988,
        sex: Sex.FEMALE,
        labs: [
          { code: 'hgb', value: 9.2 },
          { code: 'mcv', value: 70.0 },
          { code: 'crea', value: 0.8 },
        ],
      })
      .expect(201);

    const caseId: string = createRes.body.id;
    const hemaSpecId: number = createRes.body.prediction.items[0].specialtyId;
    expect(createRes.body.prediction.status).toBe('MANUAL_REVIEW');

    // MANUAL_REVIEW vakada gerekçesiz onay -> 400
    await request(app.getHttpServer())
      .post(`/api/cases/${caseId}/decision`)
      .set('Authorization', `Bearer ${physicianToken}`)
      .send({
        type: DecisionType.APPROVE,
        selectedSpecialtyId: hemaSpecId,
        timeToDecisionMs: 4200,
      })
      .expect(400);

    // Gerekçeli onay -> 201 + nötr SMS
    const decRes = await request(app.getHttpServer())
      .post(`/api/cases/${caseId}/decision`)
      .set('Authorization', `Bearer ${physicianToken}`)
      .send({
        type: DecisionType.APPROVE,
        selectedSpecialtyId: hemaSpecId,
        reason: DecisionReason.CLINICAL_JUDGEMENT,
        note: 'E2E test onayı',
        timeToDecisionMs: 5100,
      })
      .expect(201);

    expect(decRes.body.notification.message).toBe(
      'Hekiminizin önerisiyle Hematoloji için randevu almanız önerilir.',
    );

    // İkinci karar -> 409 Conflict
    await request(app.getHttpServer())
      .post(`/api/cases/${caseId}/decision`)
      .set('Authorization', `Bearer ${physicianToken}`)
      .send({
        type: DecisionType.REJECT,
        reason: DecisionReason.INSUFFICIENT_DATA,
      })
      .expect(409);

    // Hash zinciri doğrulaması
    const verifyRes = await request(app.getHttpServer())
      .get('/api/admin/audit-logs/verify')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(verifyRes.body.valid).toBe(true);
  });

  it('rejects OVERRIDE without reason with 400', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/api/cases')
      .set('Authorization', `Bearer ${physicianToken}`)
      .send({
        birthYear: 1990,
        sex: Sex.MALE,
        labs: [{ code: 'hgb', value: 14.2 }, { code: 'crea', value: 0.9 }],
      })
      .expect(201);

    const specsRes = await request(app.getHttpServer())
      .get('/api/catalog/specialties')
      .set('Authorization', `Bearer ${physicianToken}`)
      .expect(200);
    const nephId = specsRes.body.find((s: { code: string }) => s.code === 'NEPHROLOGY').id;

    await request(app.getHttpServer())
      .post(`/api/cases/${createRes.body.id}/decision`)
      .set('Authorization', `Bearer ${physicianToken}`)
      .send({ type: DecisionType.OVERRIDE, selectedSpecialtyId: nephId })
      .expect(400);

    // Top-3 içindeki bir bölüme OVERRIDE -> 400 (APPROVE kullanılmalı)
    const top1SpecId: number = createRes.body.prediction.items[0].specialtyId;
    await request(app.getHttpServer())
      .post(`/api/cases/${createRes.body.id}/decision`)
      .set('Authorization', `Bearer ${physicianToken}`)
      .send({ type: DecisionType.OVERRIDE, selectedSpecialtyId: top1SpecId, reason: DecisionReason.OTHER })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/cases/${createRes.body.id}/decision`)
      .set('Authorization', `Bearer ${physicianToken}`)
      .send({
        type: DecisionType.OVERRIDE,
        selectedSpecialtyId: nephId,
        reason: DecisionReason.PATIENT_HISTORY,
        timeToDecisionMs: 3800,
      })
      .expect(201);
  });

  it('assigns a case to its creator and hides it from other physicians', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/api/cases')
      .set('Authorization', `Bearer ${physicianToken}`)
      .send({ birthYear: 1975, sex: Sex.MALE, labs: [{ code: 'hgb', value: 10.1 }] })
      .expect(201);
    const caseId: string = createRes.body.id;
    const hekim1Id: string = createRes.body.assignedPhysician.id;
    expect(createRes.body.assignedPhysician.fullName).toBe('Dr. Ayşe Yılmaz');

    // Diğer hekim: listede göremez, detayına / tahminine / kararına erişemez (403)
    const list2 = await request(app.getHttpServer())
      .get('/api/cases?pageSize=100')
      .set('Authorization', `Bearer ${physician2Token}`)
      .expect(200);
    expect(list2.body.items.some((c: { id: string }) => c.id === caseId)).toBe(false);
    for (const c of list2.body.items as Array<{ assignedPhysician: { id: string } | null }>) {
      expect(c.assignedPhysician?.id).not.toBe(hekim1Id);
    }
    await request(app.getHttpServer())
      .get(`/api/cases/${caseId}`)
      .set('Authorization', `Bearer ${physician2Token}`)
      .expect(403);
    await request(app.getHttpServer())
      .post(`/api/cases/${caseId}/predict`)
      .set('Authorization', `Bearer ${physician2Token}`)
      .expect(403);
    await request(app.getHttpServer())
      .post(`/api/cases/${caseId}/decision`)
      .set('Authorization', `Bearer ${physician2Token}`)
      .send({ type: DecisionType.REJECT, reason: DecisionReason.OTHER })
      .expect(403);

    // Yönetici tüm vakaları görür
    const adminList = await request(app.getHttpServer())
      .get('/api/cases?pageSize=100')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(adminList.body.items.some((c: { id: string }) => c.id === caseId)).toBe(true);
  });

  it('lets admin reassign an open case; new physician can then decide, old one cannot', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/api/cases')
      .set('Authorization', `Bearer ${physicianToken}`)
      .send({ birthYear: 1982, sex: Sex.FEMALE, labs: [{ code: 'hgb', value: 9.5 }] })
      .expect(201);
    const caseId: string = createRes.body.id;

    const physicians = await request(app.getHttpServer())
      .get('/api/admin/physicians')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const hekim2 = physicians.body.find((p: { email: string }) => p.email === 'hekim2@akykds.local');

    // Hekim aktarım yapamaz
    await request(app.getHttpServer())
      .patch(`/api/cases/${caseId}/assignment`)
      .set('Authorization', `Bearer ${physicianToken}`)
      .send({ physicianId: hekim2.id })
      .expect(403);

    const reassignRes = await request(app.getHttpServer())
      .patch(`/api/cases/${caseId}/assignment`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ physicianId: hekim2.id })
      .expect(200);
    expect(reassignRes.body.assignedPhysician.id).toBe(hekim2.id);

    await request(app.getHttpServer())
      .post(`/api/cases/${caseId}/decision`)
      .set('Authorization', `Bearer ${physicianToken}`)
      .send({ type: DecisionType.REJECT, reason: DecisionReason.OTHER })
      .expect(403);
    const rejectRes = await request(app.getHttpServer())
      .post(`/api/cases/${caseId}/decision`)
      .set('Authorization', `Bearer ${physician2Token}`)
      .send({ type: DecisionType.REJECT, reason: DecisionReason.INSUFFICIENT_DATA })
      .expect(201);
    expect(rejectRes.body.notification.template).toBe('REVIEW_REQUIRED');

    // Karar verilmiş vaka aktarılamaz
    await request(app.getHttpServer())
      .patch(`/api/cases/${caseId}/assignment`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ physicianId: hekim2.id })
      .expect(409);
  });

  it('assigns admin-created cases to an active physician', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/api/cases')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ birthYear: 1970, sex: Sex.MALE, labs: [{ code: 'hgb', value: 13.9 }], autoPredict: false })
      .expect(201);
    expect(['Dr. Ayşe Yılmaz', 'Dr. Mehmet Demir']).toContain(createRes.body.assignedPhysician.fullName);
  });

  it('returns 400/409 instead of 500 for invalid input', async () => {
    const server = app.getHttpServer();
    await request(server).get('/api/cases?status=FOO').set('Authorization', `Bearer ${physicianToken}`).expect(400);
    await request(server)
      .get('/api/admin/audit-logs?limit=abc')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
    await request(server).get('/api/cases/not-a-uuid').set('Authorization', `Bearer ${physicianToken}`).expect(400);

    const protocolNo = `E2E-DUP-${Date.now()}`;
    const body = { protocolNo, birthYear: 1980, sex: Sex.MALE, labs: [{ code: 'hgb', value: 13 }], autoPredict: false };
    await request(server).post('/api/cases').set('Authorization', `Bearer ${physicianToken}`).send(body).expect(201);
    await request(server).post('/api/cases').set('Authorization', `Bearer ${physicianToken}`).send(body).expect(409);

    await request(server)
      .post('/api/cases')
      .set('Authorization', `Bearer ${physicianToken}`)
      .send({ birthYear: 1980, sex: Sex.MALE, labs: [{ code: 'hgb', value: -1 }], autoPredict: false })
      .expect(400);
    await request(server)
      .post('/api/cases')
      .set('Authorization', `Bearer ${physicianToken}`)
      .send({ birthYear: new Date().getFullYear() + 1, sex: Sex.MALE, labs: [{ code: 'hgb', value: 13 }], autoPredict: false })
      .expect(400);
  });

  it('converts entered units to the standard unit and keeps the entered value', async () => {
    const server = app.getHttpServer();
    const res = await request(server)
      .post('/api/cases')
      .set('Authorization', `Bearer ${physicianToken}`)
      .send({
        birthYear: 1970,
        sex: Sex.MALE,
        labs: [
          { code: 'hgb', value: 135, unit: 'g/L' },
          { code: 'crea', value: 88.4, unit: 'µmol/L' },
          { code: 'glu', value: 100 },
        ],
        autoPredict: false,
      })
      .expect(201);
    const byCode = Object.fromEntries(res.body.results.map((r: any) => [r.labTest.code, r]));
    expect(byCode.hgb.value).toBeCloseTo(13.5, 3);
    expect(byCode.hgb.unit).toBe('g/L');
    expect(byCode.hgb.originalValue).toBe(135);
    expect(byCode.crea.value).toBeCloseTo(1.0, 3);
    expect(byCode.glu.originalValue).toBeNull();
    expect(byCode.glu.unit).toBe('mg/dL');

    await request(server)
      .post('/api/cases')
      .set('Authorization', `Bearer ${physicianToken}`)
      .send({ birthYear: 1970, sex: Sex.MALE, labs: [{ code: 'hgb', value: 13, unit: 'mg/dL' }], autoPredict: false })
      .expect(400);

    const cat = await request(server).get('/api/catalog/lab-tests').set('Authorization', `Bearer ${physicianToken}`).expect(200);
    const crea = cat.body.find((t: any) => t.code === 'crea');
    expect(crea.units[0]).toBe('mg/dL');
    expect(crea.units).toContain('µmol/L');
  });

  it('computes admin stats consistently with the database', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const dbTotal = await prisma.physicianDecision.count();
    expect(res.body.decisions.total).toBe(dbTotal);
    const perPhysician = res.body.physicians.reduce((a: number, p: { totalDecisions: number }) => a + p.totalDecisions, 0);
    expect(perPhysician).toBe(dbTotal);
    expect(res.body.cases.total).toBe(await prisma.labCase.count());
  });

  it('filters admin stats, decisions and audit logs by date range', async () => {
    const server = app.getHttpServer();
    const auth = { Authorization: `Bearer ${adminToken}` };
    const today = new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);

    const all = await request(server).get('/api/admin/stats').set(auth).expect(200);
    const todayStats = await request(server).get(`/api/admin/stats?from=${today}&to=${today}`).set(auth).expect(200);
    expect(todayStats.body.decisions.total).toBeGreaterThan(0);
    expect(todayStats.body.decisions.total).toBeLessThanOrEqual(all.body.decisions.total);

    const future = await request(server).get('/api/admin/stats?from=2099-01-01').set(auth).expect(200);
    expect(future.body.cases.total).toBe(0);
    expect(future.body.decisions.total).toBe(0);
    expect(future.body.physicians.every((p: { totalDecisions: number }) => p.totalDecisions === 0)).toBe(true);

    const decisions = await request(server).get(`/api/admin/decisions?from=${today}`).set(auth).expect(200);
    expect(decisions.body.length).toBe(todayStats.body.decisions.total);
    const d = decisions.body[0];
    expect(d).toHaveProperty('ageAtCase');
    expect(d).toHaveProperty('modelTop1');
    expect(JSON.stringify(d)).not.toMatch(/protocolNo|phone|birthYear|note/);

    await request(server).get('/api/admin/decisions?from=2099-01-01').set(auth).expect(200).expect([]);
    const logs = await request(server).get('/api/admin/audit-logs?to=2000-01-01').set(auth).expect(200);
    expect(logs.body).toEqual([]);

    await request(server).get('/api/admin/stats?from=2026-12-31&to=2026-12-01').set(auth).expect(400);
    await request(server).get('/api/admin/stats?from=2026-02-31').set(auth).expect(400);
    await request(server).get('/api/admin/stats?from=31.12.2026').set(auth).expect(400);
  });

  it('exports decisions as CSV without patient identifiers and records it in the audit log', async () => {
    const server = app.getHttpServer();
    await request(server)
      .get('/api/admin/decisions/export')
      .set('Authorization', `Bearer ${physicianToken}`)
      .expect(403);

    const res = await request(server)
      .get('/api/admin/decisions/export?from=2026-01-01')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.headers['content-disposition']).toMatch(/attachment; filename="kararlar_2026-01-01_bugun.csv"/);
    const text: string = res.text;
    expect(text.charCodeAt(0)).toBe(0xfeff);
    const lines = text.replace(/^\uFEFF/, '').trim().split('\r\n');
    expect(lines[0].split(';')).toEqual([
      'karar_id', 'karar_tarihi_tr', 'vaka_id', 'hasta_yasi', 'hasta_cinsiyeti', 'karar_turu', 'secilen_bolum',
      'secilen_sira', 'model_onerisi_1', 'model_olasiligi_1', 'tahmin_durumu', 'model_surumu', 'gerekce',
      'karar_suresi_sn', 'hekim',
    ]);
    expect(lines.length).toBeGreaterThan(1);

    const patients = await prisma.patient.findMany({ select: { protocolNo: true, phoneMasked: true } });
    for (const p of patients) {
      expect(text).not.toContain(p.protocolNo);
      if (p.phoneMasked) expect(text).not.toContain(p.phoneMasked);
    }

    const last = await prisma.auditLog.findFirst({ where: { action: 'DECISIONS_EXPORTED' }, orderBy: { id: 'desc' } });
    expect(last?.payload).toMatchObject({ rows: lines.length - 1 });
  });

  it('serves the OpenAPI document with every route', async () => {
    const res = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    const paths = Object.keys(res.body.paths);
    for (const p of ['/api/auth/login', '/api/auth/logout', '/api/cases', '/api/admin/decisions/export', '/api/public/evaluate']) {
      expect(paths).toContain(p);
    }
    await request(app.getHttpServer()).get('/api/docs').expect(200);
  });

  it('paginates the case list', async () => {
    const server = app.getHttpServer();
    const p1 = await request(server)
      .get('/api/cases?page=1&pageSize=2')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(p1.body.items).toHaveLength(2);
    expect(p1.body.total).toBeGreaterThan(2);
    const p2 = await request(server)
      .get('/api/cases?page=2&pageSize=2')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(p2.body.items[0].id).not.toBe(p1.body.items[0].id);
    await request(server).get('/api/cases?pageSize=1000').set('Authorization', `Bearer ${adminToken}`).expect(400);
  });

  it('blocks re-prediction on a decided case', async () => {
    const server = app.getHttpServer();
    const createRes = await request(server)
      .post('/api/cases')
      .set('Authorization', `Bearer ${physicianToken}`)
      .send({ birthYear: 1985, sex: Sex.FEMALE, labs: [{ code: 'hgb', value: 9.1 }] })
      .expect(201);
    await request(server)
      .post(`/api/cases/${createRes.body.id}/decision`)
      .set('Authorization', `Bearer ${physicianToken}`)
      .send({ type: DecisionType.REJECT, reason: DecisionReason.INSUFFICIENT_DATA })
      .expect(201);
    await request(server)
      .post(`/api/cases/${createRes.body.id}/predict`)
      .set('Authorization', `Bearer ${physicianToken}`)
      .expect(409);
  });

  it('keeps the audit hash chain valid under concurrent writes', async () => {
    const server = app.getHttpServer();
    await Promise.all(
      Array.from({ length: 15 }, () =>
        request(server)
          .post('/api/cases')
          .set('Authorization', `Bearer ${physicianToken}`)
          .send({ birthYear: 1979, sex: Sex.MALE, labs: [{ code: 'hgb', value: 12 }], autoPredict: false })
          .expect(201),
      ),
    );
    const verifyRes = await request(server)
      .get('/api/admin/audit-logs/verify')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(verifyRes.body.valid).toBe(true);
  });

  it('keeps the session in an httpOnly cookie and clears it on logout', async () => {
    const server = app.getHttpServer();
    const login = await request(server)
      .post('/api/auth/login')
      .send({ email: 'hekim@akykds.local', password: 'Hekim123!' })
      .expect(201);
    const setCookie = ([] as string[]).concat(login.headers['set-cookie'] ?? []);
    const session = setCookie.find((c) => c.startsWith('akykds_session='));
    expect(session).toBeDefined();
    expect(session).toMatch(/HttpOnly/i);
    expect(session).toMatch(/SameSite=Strict/i);
    expect(session).toMatch(/Path=\/api/);
    const cookie = session!.split(';')[0];

    const noSession = await request(server).get('/api/auth/session').expect(200);
    expect(noSession.body).toEqual({ user: null });
    const withSession = await request(server).get('/api/auth/session').set('Cookie', cookie).expect(200);
    expect(withSession.body.user.email).toBe('hekim@akykds.local');
    const me = await request(server).get('/api/auth/me').set('Cookie', cookie).expect(200);
    expect(me.body.email).toBe('hekim@akykds.local');
    await request(server).get('/api/cases').set('Cookie', cookie).expect(200);
    await request(server).get('/api/auth/me').set('Cookie', 'akykds_session=bozuk').expect(401);

    const out = await request(server).post('/api/auth/logout').set('Cookie', cookie).expect(204);
    const cleared = ([] as string[]).concat(out.headers['set-cookie'] ?? []).find((c) => c.startsWith('akykds_session='));
    expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970/);
  });

  it('rate-limits repeated login attempts', async () => {
    const server = app.getHttpServer();
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++) {
      const res = await request(server)
        .post('/api/auth/login')
        .send({ email: 'yok@akykds.local', password: 'yanlis-parola' });
      statuses.push(res.status);
    }
    expect(statuses).toContain(429);
  });

  it('blocks UPDATE and DELETE on audit_logs via PostgreSQL trigger', async () => {
    await expect(
      prisma.$executeRawUnsafe(`UPDATE audit_logs SET action = 'TAMPERED' WHERE id = (SELECT MIN(id) FROM audit_logs)`),
    ).rejects.toThrow();

    await expect(
      prisma.$executeRawUnsafe(`DELETE FROM audit_logs WHERE id = (SELECT MIN(id) FROM audit_logs)`),
    ).rejects.toThrow();
  });
});
