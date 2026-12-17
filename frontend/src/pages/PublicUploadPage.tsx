import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Container,
  Form,
  Nav,
  ProgressBar,
  Row,
  Spinner,
  Table,
} from 'react-bootstrap';
import {
  ApiError,
  PublicEvaluateResult,
  PublicLabTest,
  PublicParseResult,
  publicApi,
} from '../api/client';
import { Sex } from '../types/api';
import { formatPct } from '../utils/labels';

/**
 * Halka açık tahlil yükleme ve ön değerlendirme sayfası (Aşama 5).
 *
 * Gizlilik: girilen değerler yalnızca bu sayfanın belleğinde tutulur; tarayıcıya
 * (localStorage vb.) ve sunucuda veritabanına yazılmaz. Sayfadan çıkınca silinir.
 */

interface Row {
  key: number;
  code: string;
  value: string;
  unit: string; // boş = standart birim
  sourceName?: string;
  needsUnit?: boolean;
}

type Step = 'consent' | 'input' | 'result';

const CSV_TEMPLATE =
  'tahlil;deger;birim\nYaş;45;\nCinsiyet;Kadın;\nHemoglobin;13,5;g/dL\nKreatinin;0,8;mg/dL\nGlukoz;95;mg/dL\n';

let rowKey = 1;
const newRow = (code = '', value = '', unit = ''): Row => ({ key: rowKey++, code, value, unit });

export const PublicUploadPage: React.FC = () => {
  const [step, setStep] = useState<Step>('consent');
  const [consent, setConsent] = useState(false);
  const [tests, setTests] = useState<PublicLabTest[]>([]);
  const [age, setAge] = useState('');
  const [sex, setSex] = useState<Sex | ''>('');
  const [rows, setRows] = useState<Row[]>([newRow('hgb'), newRow('crea'), newRow('glu')]);
  const [parsed, setParsed] = useState<PublicParseResult | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PublicEvaluateResult | null>(null);
  const [tab, setTab] = useState<string>('form');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    publicApi
      .labTests()
      .then(setTests)
      .catch(() => setError('Tahlil listesi yüklenemedi. Sayfayı yenileyin.'));
  }, []);

  const testByCode = useMemo(() => new Map(tests.map((t) => [t.code, t])), [tests]);

  const updateRow = (key: number, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const resetAll = () => {
    setRows([newRow('hgb'), newRow('crea'), newRow('glu')]);
    setAge('');
    setSex('');
    setParsed(null);
    setReviewed(false);
    setResult(null);
    setError(null);
    setTab('form');
    setStep('input');
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const r = await publicApi.parse(file);
      setParsed(r);
      setReviewed(false);
      setRows(
        r.labs.map((l) => ({
          ...newRow(l.code, String(l.value).replace('.', ','), l.unitRecognized ? l.unit ?? '' : ''),
          sourceName: l.sourceName,
          needsUnit: !l.unitRecognized,
        })),
      );
      if (r.age != null) setAge(String(r.age));
      if (r.sex) setSex(r.sex);
      setTab('form');
    } catch (err) {
      setParsed(null);
      setError(err instanceof ApiError ? err.message : 'Dosya okunamadı.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const downloadTemplate = () => {
    const blob = new Blob(['\uFEFF' + CSV_TEMPLATE], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tahlil-sablonu.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const ageNum = Number(age);
    if (!age || !Number.isInteger(ageNum) || ageNum < 0 || ageNum > 120) {
      setError('Yaşınızı 0–120 arasında tam sayı olarak girin.');
      return;
    }
    if (!sex) {
      setError('Cinsiyet seçin.');
      return;
    }
    const labs: { code: string; value: number; unit?: string }[] = [];
    const seen = new Set<string>();
    for (const r of rows) {
      if (!r.code && !r.value.trim()) continue;
      const name = testByCode.get(r.code)?.nameTr ?? r.code;
      const raw = r.value.trim().replace(',', '.');
      const val = Number(raw);
      if (!r.code || raw === '' || !Number.isFinite(val)) {
        setError(`Değer boş veya geçersiz: ${name || '(tahlil seçilmedi)'}. Değeri girin ya da satırı silin.`);
        return;
      }
      if (val < 0) {
        setError(`Değer negatif olamaz: ${name}`);
        return;
      }
      if (r.needsUnit && !r.unit) {
        setError(`${name} için birimi seçin (raporlardaki birim tanınmadı).`);
        return;
      }
      if (seen.has(r.code)) {
        setError(`${name} birden fazla kez girilmiş.`);
        return;
      }
      seen.add(r.code);
      labs.push({ code: r.code, value: val, unit: r.unit || undefined });
    }
    if (labs.length === 0) {
      setError('En az bir tahlil değeri girin.');
      return;
    }
    if (parsed && !reviewed) {
      setError('Dosyadan okunan değerleri kontrol ettiğinizi onaylayın.');
      return;
    }
    setBusy(true);
    try {
      const res = await publicApi.evaluate({ age: ageNum, sex, consent, labs });
      setResult(res);
      setStep('result');
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Değerlendirme yapılamadı.');
    } finally {
      setBusy(false);
    }
  };

  // ───────────────────────── 1) Uyarı ve onay ─────────────────────────
  if (step === 'consent') {
    return (
      <Container className="py-4">
        <Row className="justify-content-center">
          <Col lg={8}>
            <Card className="shadow-sm border-0">
              <Card.Body className="p-4">
                <h2 className="h4 mb-3">Tahlil Sonucu Ön Değerlendirme</h2>
                <Alert variant="warning">
                  <strong>Bu bir tanı aracı değildir.</strong> Bu sayfa, kan tahlili değerlerinize bakarak hangi
                  polikliniğe başvurabileceğiniz konusunda yapay zekâ destekli genel bir ön bilgi verir. Sonuç bir
                  hekim değerlendirmesinin yerini tutmaz; tedavinizi değiştirmek veya ertelemek için kullanılmamalıdır.
                </Alert>
                <ul className="small text-muted">
                  <li>Girdiğiniz değerler ve yüklediğiniz dosya kaydedilmez; sayfadan çıkınca silinir.</li>
                  <li>Dosyadan okunan değerleri değerlendirmeden önce sizin kontrol etmeniz gerekir.</li>
                  <li>Model 20 yaş ve üzeri yetişkin verisiyle geliştirildi.</li>
                  <li>Acil bir durumunuz varsa 112'yi arayın.</li>
                </ul>
                <Form.Check
                  id="consent"
                  type="checkbox"
                  className="my-3"
                  label="Yukarıdaki bilgilendirmeyi okudum; sonucun tanı olmadığını anlıyorum."
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                <Button disabled={!consent} onClick={() => setStep('input')}>
                  Devam et
                </Button>
              </Card.Body>
            </Card>
          </Col>
        </Row>
      </Container>
    );
  }

  // ───────────────────────── 3) Sonuç ─────────────────────────
  if (step === 'result' && result) {
    return (
      <Container className="py-4">
        <Row className="justify-content-center">
          <Col lg={8}>
            {result.hasCriticalValue && (
              <Alert variant="danger" className="fs-6">
                <strong>Önemli:</strong> Sonuçlarınızda kritik sınırın dışında bir değer var. En kısa sürede bir sağlık
                kuruluşuna başvurun.
              </Alert>
            )}
            <Card className="shadow-sm border-0">
              <Card.Body className="p-4">
                <h2 className="h4 mb-1">Ön değerlendirme sonucu</h2>
                <div className="text-muted small mb-3">
                  Yapay zekâ destekli ön bilgi · model {result.modelVersion}
                </div>

                {result.ageWarning && (
                  <Alert variant="warning" className="py-2 small">
                    Model 20 yaş ve üzeri yetişkin verisiyle geliştirildi; 20 yaş altında sonuç daha az güvenilirdir.
                  </Alert>
                )}
                {result.fewLabs && (
                  <Alert variant="secondary" className="py-2 small">
                    Az sayıda tahlil girildi; sonuç daha az güvenilir olabilir.
                  </Alert>
                )}

                {result.allNormalNoReferral ? (
                  <Alert variant="success">
                    Girdiğiniz temel tahliller referans aralığında görünüyor ve model belirli bir bölüme yönlendirme
                    önermiyor. Yine de şikâyetiniz varsa hekiminize danışın.
                  </Alert>
                ) : (
                  <>
                    {result.noReferralMostLikely ? (
                      <>
                        <Alert variant="success">
                          Model belirgin bir bölüm yönlendirmesi önermiyor: en olası sonuç{' '}
                          <strong>“Sevk gerekmiyor”</strong> (
                          {formatPct(result.top3.find((t) => t.code === 'NO_REFERRAL')?.probability)}).
                        </Alert>
                        <h3 className="h6">Daha düşük olasılıkla değerlendirilen bölümler</h3>
                        {result.top3
                          .filter((t) => t.code !== 'NO_REFERRAL')
                          .map((t) => (
                            <div key={t.code} className="mb-3">
                              <div className="d-flex justify-content-between">
                                <span>{t.nameTr}</span>
                                <span className="text-muted small">olasılık {formatPct(t.probability)}</span>
                              </div>
                              <ProgressBar now={Math.round(t.probability * 100)} style={{ height: 6 }} />
                            </div>
                          ))}
                      </>
                    ) : (
                      <>
                        {result.top3.map((t) => (
                          <div key={t.code} className="mb-3">
                            <div className="d-flex justify-content-between">
                              <span>
                                <strong>{t.rank}.</strong> {t.nameTr}
                              </span>
                              <span className="text-muted small">olasılık {formatPct(t.probability)}</span>
                            </div>
                            <ProgressBar
                              now={Math.round(t.probability * 100)}
                              variant={t.isReferral ? 'primary' : 'secondary'}
                              style={{ height: 6 }}
                            />
                          </div>
                        ))}
                        <div className="text-muted mb-3" style={{ fontSize: '0.8rem' }}>
                          Sıralama öncelik sırasıdır: nadir görülen bölümler taban oranlarına göre öne alınır; bu yüzden
                          alt sıradaki bir bölümün yüzdesi daha yüksek olabilir.
                        </div>
                      </>
                    )}
                    <div className="text-muted mb-3" style={{ fontSize: '0.8rem' }}>
                      <strong>Bu yüzdeler tanı değildir</strong>, modelin benzer tahlil sonuçlarına bakarak verdiği
                      olasılık tahminidir.
                    </div>

                    {result.explanations.length > 0 ? (
                      <>
                        <h3 className="h6">Referans aralığı dışındaki değerleriniz</h3>
                        <ul className="small">
                          {result.explanations.map((t, i) => (
                            <li key={i}>{t}</li>
                          ))}
                        </ul>
                      </>
                    ) : (
                      !result.anyOutOfRange && (
                        <p className="small">Girdiğiniz değerlerin hepsi referans aralığında.</p>
                      )
                    )}
                  </>
                )}

                <Alert variant="info" className="mt-3 mb-3">
                  Bu sonuç bir ön bilgidir. <strong>Kesin değerlendirme için hekiminize danışın.</strong>
                </Alert>
                {result.disclaimer && result.explanations.length > 0 && (
                  <div className="text-muted small mb-3">{result.disclaimer}</div>
                )}

                <Button variant="outline-primary" onClick={resetAll}>
                  Yeni değerlendirme
                </Button>
              </Card.Body>
            </Card>
          </Col>
        </Row>
      </Container>
    );
  }

  // ───────────────────────── 2) Değer girişi / yükleme ─────────────────────────
  return (
    <Container className="py-4">
      <Row className="justify-content-center">
        <Col lg={9}>
          <Card className="shadow-sm border-0">
            <Card.Body className="p-4">
              <h2 className="h4 mb-3">Tahlil değerlerinizi girin</h2>

              <Nav variant="tabs" activeKey={tab} onSelect={(k) => setTab(k ?? 'form')} className="mb-3">
                <Nav.Item>
                  <Nav.Link eventKey="form">Değerler</Nav.Link>
                </Nav.Item>
                <Nav.Item>
                  <Nav.Link eventKey="csv">CSV yükle</Nav.Link>
                </Nav.Item>
                <Nav.Item>
                  <Nav.Link eventKey="pdf">e-Nabız PDF yükle</Nav.Link>
                </Nav.Item>
              </Nav>

              {tab === 'csv' && (
                <div className="mb-3">
                  <p className="small text-muted mb-2">
                    Sütunlar: <code>tahlil;deger;birim</code>. Tahlil adı (ör. Hemoglobin) veya kodu (ör. hgb) yazılabilir.
                  </p>
                  <Button variant="link" size="sm" className="px-0 mb-2" onClick={downloadTemplate}>
                    Şablonu indir
                  </Button>
                  <Form.Control
                    ref={fileRef}
                    type="file"
                    accept=".csv,text/csv"
                    disabled={busy}
                    onChange={(e) => handleFile((e.target as HTMLInputElement).files?.[0])}
                  />
                </div>
              )}
              {tab === 'pdf' && (
                <div className="mb-3">
                  <p className="small text-muted mb-2">
                    e-Nabız'dan indirdiğiniz "Tahlil Sonuçları" PDF'ini yükleyin (en fazla 2 MB). Taranmış veya fotoğraf
                    PDF'ler okunamaz. Ad soyad bilginiz okunmaz; dosya saklanmaz.
                  </p>
                  <Form.Control
                    ref={fileRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    disabled={busy}
                    onChange={(e) => handleFile((e.target as HTMLInputElement).files?.[0])}
                  />
                </div>
              )}
              {busy && tab !== 'form' && (
                <div className="small text-muted mb-3">
                  <Spinner size="sm" animation="border" /> Dosya okunuyor…
                </div>
              )}

              {error && (
                <Alert variant="danger" className="py-2">
                  {error}
                </Alert>
              )}

              {tab === 'form' && (
                <Form onSubmit={handleEvaluate} noValidate>
                  {parsed && (
                    <Alert variant="info" className="py-2 small">
                      Dosyadan {parsed.labs.length} tahlil okundu. Lütfen değerleri raporunuzla karşılaştırın; gerekirse
                      düzeltin.
                      {parsed.skipped.length > 0 && (
                        <details className="mt-1">
                          <summary>Kullanılmayan {parsed.skipped.length} satır</summary>
                          <ul className="mb-0 ps-3">
                            {parsed.skipped.map((s, i) => (
                              <li key={i}>
                                {s.sourceName}: {s.reason}
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </Alert>
                  )}

                  <Row className="g-3 mb-3">
                    <Col sm={4}>
                      <Form.Label htmlFor="age">Yaş</Form.Label>
                      <Form.Control id="age" type="number" min={0} max={120} value={age} onChange={(e) => setAge(e.target.value)} />
                    </Col>
                    <Col sm={4}>
                      <Form.Label htmlFor="sex">Cinsiyet</Form.Label>
                      <Form.Select id="sex" value={sex} onChange={(e) => setSex(e.target.value as Sex | '')}>
                        <option value="">Seçin</option>
                        <option value="FEMALE">Kadın</option>
                        <option value="MALE">Erkek</option>
                      </Form.Select>
                    </Col>
                  </Row>
                  {age !== '' && Number(age) < 20 && (
                    <Alert variant="warning" className="py-2 small">
                      Model 20 yaş ve üzeri yetişkin verisiyle geliştirildi; sonuç daha az güvenilir olacaktır.
                    </Alert>
                  )}

                  <Table size="sm" responsive className="align-middle">
                    <thead className="table-light">
                      <tr>
                        <th>Tahlil</th>
                        <th style={{ width: 130 }}>Değer</th>
                        <th style={{ width: 160 }}>Birim</th>
                        <th style={{ width: 50 }} />
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => {
                        const t = testByCode.get(r.code);
                        const units = t?.units ?? [];
                        return (
                          <tr key={r.key} className={r.needsUnit && !r.unit ? 'table-warning' : undefined}>
                            <td>
                              <Form.Select
                                size="sm"
                                aria-label="Tahlil"
                                value={r.code}
                                onChange={(e) => updateRow(r.key, { code: e.target.value, unit: '', needsUnit: false })}
                              >
                                <option value="">Seçin</option>
                                {tests.map((x) => (
                                  <option key={x.code} value={x.code}>
                                    {x.nameTr}
                                  </option>
                                ))}
                              </Form.Select>
                              {r.sourceName && <div className="text-muted" style={{ fontSize: '0.7rem' }}>Raporda: {r.sourceName}</div>}
                            </td>
                            <td>
                              <Form.Control
                                size="sm"
                                inputMode="decimal"
                                aria-label="Değer"
                                value={r.value}
                                onChange={(e) => updateRow(r.key, { value: e.target.value })}
                              />
                            </td>
                            <td>
                              <Form.Select
                                size="sm"
                                aria-label="Birim"
                                value={r.unit || (r.needsUnit ? '' : units[0] ?? '')}
                                onChange={(e) => updateRow(r.key, { unit: e.target.value === units[0] ? '' : e.target.value, needsUnit: r.needsUnit && !e.target.value })}
                              >
                                {r.needsUnit && !r.unit && <option value="">Birimi seçin</option>}
                                {units.map((u) => (
                                  <option key={u} value={u}>
                                    {u}
                                  </option>
                                ))}
                              </Form.Select>
                            </td>
                            <td className="text-end">
                              <Button
                                size="sm"
                                variant="outline-danger"
                                aria-label="Satırı sil"
                                onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                              >
                                ×
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </Table>
                  <Button variant="outline-secondary" size="sm" className="mb-3" onClick={() => setRows((rs) => [...rs, newRow()])}>
                    + Tahlil ekle
                  </Button>

                  {parsed && (
                    <Form.Check
                      id="reviewed"
                      className="mb-3"
                      label="Dosyadan okunan değerleri raporumla karşılaştırdım."
                      checked={reviewed}
                      onChange={(e) => setReviewed(e.target.checked)}
                    />
                  )}

                  <div className="d-flex gap-2 align-items-center">
                    <Button type="submit" disabled={busy}>
                      {busy ? <Spinner size="sm" animation="border" /> : 'Değerlendir'}
                    </Button>
                    <Badge bg="light" text="dark" className="fw-normal">
                      Değerleriniz kaydedilmez
                    </Badge>
                  </div>
                </Form>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
};
