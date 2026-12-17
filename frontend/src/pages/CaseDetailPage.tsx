import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Container,
  Form,
  ProgressBar,
  Row,
  Spinner,
  Table,
} from 'react-bootstrap';
import { Link, useLocation, useParams } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { CaseDetailDto, DecisionReason, DecisionType, PhysicianRef, Specialty } from '../types/api';
import {
  CASE_STATUS_LABEL,
  DECISION_REASON_LABEL,
  DECISION_TYPE_LABEL,
  FLAG_BADGE,
  FLAG_LABEL,
  formatDateTime,
  formatNumber,
  formatPct,
  formatRange,
  MODEL_FEATURE_LABEL,
  NOTIFICATION_TEMPLATE_LABEL,
  PREDICTION_STATUS_LABEL,
  SEX_LABEL,
  WARNING_LABEL,
} from '../utils/labels';

export const CaseDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const location = useLocation();
  // Vaka oluşturulurken model servisi hata verdiyse liste sayfası hatayı buraya taşır.
  const creationPredictionError = (location.state as { predictionError?: string | null } | null)?.predictionError;
  const [labNameByCode, setLabNameByCode] = useState<Record<string, string>>({});
  const openedAtRef = useRef<number>(Date.now());

  const [detail, setDetail] = useState<CaseDetailDto | null>(null);
  const [specialties, setSpecialties] = useState<Specialty[]>([]);
  const [loading, setLoading] = useState(true);
  const [predicting, setPredicting] = useState(false);
  const [submittingDecision, setSubmittingDecision] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [decisionType, setDecisionType] = useState<DecisionType>('APPROVE');
  const [selectedSpecialtyId, setSelectedSpecialtyId] = useState<number | ''>('');
  const [reason, setReason] = useState<DecisionReason | ''>('');
  const [note, setNote] = useState('');

  const isAdmin = user?.role === 'ADMIN';
  const [physicians, setPhysicians] = useState<PhysicianRef[]>([]);
  const [reassignTo, setReassignTo] = useState('');
  const [reassigning, setReassigning] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    api
      .getPhysicians()
      .then(setPhysicians)
      .catch(() => {
        /* aktarım listesi yüklenemezse yalnızca aktarım kontrolü boş kalır */
      });
  }, [isAdmin]);

  useEffect(() => {
    setReassignTo(detail?.assignedPhysician?.id ?? '');
  }, [detail?.assignedPhysician?.id]);

  const handleReassign = async () => {
    if (!id || !reassignTo) return;
    setReassigning(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const updated = await api.reassignCase(id, reassignTo);
      setDetail(updated);
      setSuccessMsg(`Vaka ${updated.assignedPhysician?.fullName ?? 'seçilen hekime'} adlı hekime aktarıldı.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Vaka aktarılamadı.');
    } finally {
      setReassigning(false);
    }
  };

  const loadData = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [c, specs, labTests] = await Promise.all([
        api.getCaseDetail(id),
        api.getSpecialties(),
        api.getLabTests().catch(() => []),
      ]);
      setDetail(c);
      setSpecialties(specs.filter((s) => s.isActive));
      setLabNameByCode(Object.fromEntries(labTests.map((t) => [t.code, t.nameTr])));
      if (c.prediction?.items?.[0]) {
        setSelectedSpecialtyId(c.prediction.items[0].specialtyId);
      } else if (specs[0]) {
        setSelectedSpecialtyId(specs[0].id);
      }
      openedAtRef.current = Date.now();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Vaka detayı yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handlePredict = async () => {
    if (!id) return;
    setPredicting(true);
    setError(null);
    try {
      await api.predictCase(id);
      await loadData();
      setSuccessMsg('Model tahmini ve SHAP açıklamaları üretildi.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Model tahmini üretilemedi.');
    } finally {
      setPredicting(false);
    }
  };

  const isManualReview = detail?.prediction?.status === 'MANUAL_REVIEW';
  const reasonRequired =
    decisionType === 'OVERRIDE' ||
    decisionType === 'REJECT' ||
    (decisionType === 'APPROVE' && Boolean(isManualReview));

  // OVERRIDE yalnızca Top-3 dışındaki bölümler içindir; Top-3'ten biri seçilecekse APPROVE kullanılır.
  const top3SpecialtyIds = new Set((detail?.prediction?.items ?? []).map((it) => it.specialtyId));
  const overrideOptions = specialties.filter((s) => !top3SpecialtyIds.has(s.id));

  const handleDecisionTypeChange = (nextType: DecisionType) => {
    setDecisionType(nextType);
    if (nextType === 'APPROVE' && detail?.prediction?.items?.[0]) {
      setSelectedSpecialtyId(detail.prediction.items[0].specialtyId);
    } else if (nextType === 'OVERRIDE') {
      setSelectedSpecialtyId(overrideOptions[0]?.id ?? '');
    }
  };

  const specialtyNameByCode = Object.fromEntries(specialties.map((s) => [s.code, s.nameTr]));
  const featureLabel = (code: string) => labNameByCode[code] ?? MODEL_FEATURE_LABEL[code] ?? code;

  const handleSubmitDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setError(null);
    setSuccessMsg(null);

    if (reasonRequired && !reason) {
      setError('Bu karar türü / manuel inceleme durumu için gerekçe kodu seçmek zorunludur.');
      return;
    }

    if ((decisionType === 'APPROVE' || decisionType === 'OVERRIDE') && selectedSpecialtyId === '') {
      setError('Lütfen yönlendirilecek bölümü seçiniz.');
      return;
    }

    setSubmittingDecision(true);
    try {
      const elapsedMs = Math.max(0, Date.now() - openedAtRef.current);
      await api.submitDecision(id, {
        type: decisionType,
        selectedSpecialtyId: decisionType === 'REJECT' ? null : Number(selectedSpecialtyId),
        reason: reason || undefined,
        note: note.trim() || undefined,
        timeToDecisionMs: elapsedMs,
      });
      await loadData();
      setSuccessMsg('Hekim kararı ve denetim kaydı başarıyla kaydedildi.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Karar kaydedilemedi.');
    } finally {
      setSubmittingDecision(false);
    }
  };

  if (loading) {
    return (
      <Container className="py-5 text-center">
        <Spinner animation="border" />
      </Container>
    );
  }

  if (!detail) {
    return (
      <Container className="py-4">
        <Alert variant="danger">{error ?? 'Vaka bulunamadı.'}</Alert>
        <Link to="/hekim" className="btn btn-outline-secondary btn-sm">
          ← Vaka Kuyruğuna Dön
        </Link>
      </Container>
    );
  }

  const pred = detail.prediction;
  const maxAbsShap =
    pred && pred.explanations.length > 0
      ? Math.max(...pred.explanations.map((ex) => Math.abs(ex.shapValue)), 0.01)
      : 1;
  // Kural katmanı tüm çekirdek tahlilleri normal bulduysa ve model de "sevk gerekmiyor" diyorsa,
  // SHAP maddeleri ("glukoz normal, albümin normal…") yeni bilgi vermez; tek satır özet gösterilir.
  const normalNoReferral =
    !!pred?.allNormalByRule && pred.items.find((i) => i.rank === 1)?.specialty.code === 'NO_REFERRAL';

  return (
    <Container className="py-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <Link to="/hekim" className="text-decoration-none small">
            ← Hekim Vaka Kuyruğuna Dön
          </Link>
          <h3 className="mb-0 mt-1">
            Vaka: {detail.patient.protocolNo}{' '}
            <Badge
              bg={
                detail.status === 'DECIDED'
                  ? 'success'
                  : detail.status === 'AWAITING_DECISION'
                    ? 'primary'
                    : 'secondary'
              }
              className="fs-6"
            >
              {CASE_STATUS_LABEL[detail.status]}
            </Badge>
          </h3>
        </div>
        <div className="text-muted small">
          Yaş: <strong>{detail.ageAtCase}</strong> · Cinsiyet:{' '}
          <strong>{SEX_LABEL[detail.patient.sex]}</strong> · İletişim:{' '}
          <strong>{detail.patient.phoneMasked ?? '-'}</strong> · Atanan hekim:{' '}
          <strong>{detail.assignedPhysician?.fullName ?? 'Atanmamış'}</strong>
          {isAdmin && detail.status !== 'DECIDED' && physicians.length > 0 && (
            <div className="d-flex gap-2 mt-2 justify-content-end">
              <Form.Select
                size="sm"
                style={{ maxWidth: 220 }}
                value={reassignTo}
                onChange={(e) => setReassignTo(e.target.value)}
                aria-label="Vakayı aktarılacak hekim"
              >
                {!detail.assignedPhysician && <option value="">Hekim seçin...</option>}
                {physicians.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName}
                  </option>
                ))}
              </Form.Select>
              <Button
                size="sm"
                variant="outline-primary"
                disabled={reassigning || !reassignTo || reassignTo === detail.assignedPhysician?.id}
                onClick={() => void handleReassign()}
              >
                {reassigning ? <Spinner size="sm" /> : 'Hekime Aktar'}
              </Button>
            </div>
          )}
        </div>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {successMsg && <Alert variant="success">{successMsg}</Alert>}
      {creationPredictionError && !pred && (
        <Alert variant="warning">
          <strong>Vaka kaydedildi ancak model tahmini üretilemedi.</strong>
          <div className="small mt-1">{creationPredictionError}</div>
          <div className="small">Model servisi çalışıyorsa aşağıdaki düğmeyle tahmini yeniden deneyebilirsiniz.</div>
        </Alert>
      )}
      {detail.ageAtCase < 20 && (
        <Alert variant="warning" className="py-2 small">
          Hasta {detail.ageAtCase} yaşında. Model yalnızca 20 yaş ve üzeri verilerle eğitildi; öneriler bu hasta için
          güvenilir olmayabilir.
        </Alert>
      )}

      <Row className="g-3">
        {/* Modül 1: Nesnel Veri Paneli */}
        <Col lg={5}>
          <Card className="shadow-sm border-0 h-100">
            <Card.Header className="bg-white fw-semibold">
              1. Nesnel Veri Paneli (Referans Karşılaştırmalı Tahliller)
            </Card.Header>
            <Card.Body className="p-0">
              <Table size="sm" responsive className="mb-0 align-middle">
                <thead className="table-light">
                  <tr>
                    <th>Tahlil</th>
                    <th>Değer</th>
                    <th>Referans</th>
                    <th>Durum</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.results.map((r) => {
                    const rowClass =
                      r.flag === 'CRITICAL_LOW' || r.flag === 'CRITICAL_HIGH'
                        ? 'critical-row'
                        : r.flag === 'LOW' || r.flag === 'HIGH'
                          ? 'abnormal-row'
                          : '';
                    const refText = r.referenceRange
                      ? formatRange(r.referenceRange.low, r.referenceRange.high)
                      : '-';
                    const critParts: string[] = [];
                    if (r.referenceRange?.criticalLow != null) critParts.push(`< ${formatNumber(r.referenceRange.criticalLow)}`);
                    if (r.referenceRange?.criticalHigh != null) critParts.push(`> ${formatNumber(r.referenceRange.criticalHigh)}`);
                    return (
                      <tr key={r.id} className={rowClass}>
                        <td>
                          <div className="fw-semibold small">{r.labTest.nameTr}</div>
                          <div className="text-muted" style={{ fontSize: '0.72rem' }}>
                            {r.labTest.code}
                            {r.labTest.requiredCore ? ' · Zorunlu çekirdek' : ''}
                          </div>
                        </td>
                        <td>
                          <strong>{formatNumber(r.value)}</strong>{' '}
                          <span className="text-muted small">{r.labTest.unit}</span>
                          {r.originalValue != null && (
                            <div className="text-muted" style={{ fontSize: '0.7rem' }}>
                              Girilen: {formatNumber(r.originalValue)} {r.unit}
                            </div>
                          )}
                        </td>
                        <td className="small text-muted">
                          {refText}
                          {critParts.length > 0 && (
                            <div className="text-danger" style={{ fontSize: '0.7rem' }}>
                              Kritik: {critParts.join(' / ')}
                            </div>
                          )}
                        </td>
                        <td>
                          <Badge
                            bg={FLAG_BADGE[r.flag]}
                            text={r.flag === 'LOW' || r.flag === 'HIGH' ? 'dark' : undefined}
                          >
                            {FLAG_LABEL[r.flag]}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            </Card.Body>
          </Card>
        </Col>

        {/* Modül 2: Yapay Zeka Karar & SHAP Gerekçelendirme Paneli */}
        <Col lg={4}>
          <Card className="shadow-sm border-0 h-100">
            <Card.Header className="bg-white fw-semibold d-flex justify-content-between align-items-center">
              <span>2. Yapay Zeka Karar &amp; SHAP Paneli</span>
              {pred && (
                <Badge bg="dark" className="fw-normal">
                  {pred.modelVersion}
                </Badge>
              )}
            </Card.Header>
            <Card.Body>
              {!pred ? (
                <div className="text-center py-4">
                  <p className="text-muted">Bu vaka için henüz model tahmini üretilmemiş.</p>
                  <Button variant="primary" disabled={predicting} onClick={() => void handlePredict()}>
                    {predicting ? (
                      <>
                        <Spinner size="sm" className="me-2" /> Model Çalıştırılıyor...
                      </>
                    ) : (
                      'Model Tahmini Üret'
                    )}
                  </Button>
                </div>
              ) : (
                <>
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <Badge
                      bg={pred.status === 'AUTO_SUGGESTION' ? 'info' : 'warning'}
                      text={pred.status === 'AUTO_SUGGESTION' ? undefined : 'dark'}
                      className="fs-6"
                    >
                      {PREDICTION_STATUS_LABEL[pred.status]}
                    </Badge>
                    <span className="small text-muted">
                      Eşik: {formatPct(pred.threshold)} · Top-1: {formatPct(pred.topConfidence)}
                    </span>
                  </div>

                  {pred.allNormalByRule && !normalNoReferral && (
                    <Alert variant="success" className="py-2 small">
                      Kural katmanı: Tüm zorunlu çekirdek tahliller referans aralığı içinde.
                    </Alert>
                  )}

                  {pred.criticalAlerts && pred.criticalAlerts.length > 0 && (
                    <Alert variant="danger" className="py-2 small">
                      <strong>Kritik Bölüm Uyarısı:</strong>
                      <ul className="mb-0 mt-1 ps-3">
                        {pred.criticalAlerts.map((ca, idx) => (
                          <li key={idx}>
                            {specialtyNameByCode[ca.specialty] ?? ca.specialty}:{' '}
                            {formatPct(ca.probability)} (Temel oran: {formatPct(ca.prior)}, Lift:{' '}
                            {formatNumber(ca.lift)}x)
                          </li>
                        ))}
                      </ul>
                    </Alert>
                  )}

                  {pred.warnings && pred.warnings.length > 0 && (
                    <Alert variant="secondary" className="py-2 small">
                      <strong>Model uyarıları:</strong>
                      <ul className="mb-0 mt-1 ps-3">
                        {pred.warnings.map((w, i) => (
                          <li key={i}>{WARNING_LABEL[w] ?? w}</li>
                        ))}
                      </ul>
                    </Alert>
                  )}

                  <h6 className="mt-3 mb-1">Top-3 Poliklinik Önerisi</h6>
                  <div className="text-muted mb-2" style={{ fontSize: '0.72rem' }}>
                    Sıralama öncelik sırasıdır: nadir görülen bölümler taban oranlarına göre öne alınır. Yüzdeler
                    modelin kalibre olasılığıdır; bu yüzden alt sıradaki bir bölümün yüzdesi daha yüksek olabilir.
                  </div>
                  {pred.items.map((item) => (
                    <div key={item.id} className="mb-2">
                      <div className="d-flex justify-content-between small">
                        <span>
                          <strong>#{item.rank}</strong> {item.specialty.nameTr}
                        </span>
                        <span>
                          {formatPct(item.probability)}
                          {item.lift != null ? ` (Lift ${formatNumber(item.lift)}x)` : ''}
                        </span>
                      </div>
                      <ProgressBar
                        now={Math.round(item.probability * 100)}
                        variant={item.rank === 1 ? 'primary' : 'info'}
                        style={{ height: '8px' }}
                      />
                    </div>
                  ))}

                  {normalNoReferral ? (
                    <Alert variant="success" className="mt-4 py-2 small">
                      Tüm zorunlu çekirdek tahliller referans aralığında; model de “sevk gerekmiyor” sonucunu
                      destekliyor.
                    </Alert>
                  ) : (
                    <>
                    <h6 className="mt-4 mb-2">SHAP Öznitelik Katkıları</h6>
                    {pred.explanations.map((ex) => {
                      const widthPct = Math.min(
                        100,
                        Math.round((Math.abs(ex.shapValue) / maxAbsShap) * 100),
                      );
                      const positive = ex.shapValue >= 0;
                      return (
                        <div key={ex.id} className="mb-2 pb-2 border-bottom">
                          <div className="d-flex justify-content-between small">
                            <strong>
                              {ex.rank}. {featureLabel(ex.featureCode)}
                              {ex.featureValue != null ? ` = ${formatNumber(ex.featureValue)}` : ''}
                            </strong>
                            <span className={positive ? 'text-danger' : 'text-primary'}>
                              {positive ? '+' : ''}
                              {ex.shapValue.toLocaleString('tr-TR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}
                            </span>
                          </div>
                          <div className="bg-light rounded my-1">
                            <div
                              className={`shap-bar ${positive ? 'bg-danger' : 'bg-primary'}`}
                              style={{ width: `${widthPct}%` }}
                            />
                          </div>
                          {ex.text && <div className="small text-muted">{ex.text}</div>}
                        </div>
                      );
                    })}

                    <div className="small text-muted mt-3 fst-italic">
                      {pred.disclaimer ?? 'SHAP modelin neyi kullandığını gösterir; nedensellik kanıtlamaz.'}
                    </div>
                    </>
                  )}
                </>
              )}
            </Card.Body>
          </Card>
        </Col>

        {/* Modül 3: Hekim Onay & Aksiyon Paneli */}
        <Col lg={3}>
          <Card className="shadow-sm border-0 h-100">
            <Card.Header className="bg-white fw-semibold">
              3. Hekim Onay &amp; Aksiyon Paneli
            </Card.Header>
            <Card.Body>
              {detail.decision ? (
                <>
                  <Alert variant="success" className="py-2">
                    <strong>Karar Tamamlandı</strong>
                    <div className="small mt-1">
                      <div>Tür: {DECISION_TYPE_LABEL[detail.decision.type]}</div>
                      <div>
                        Bölüm: {detail.decision.selectedSpecialty?.nameTr ?? 'Sevk seçilmedi'}
                      </div>
                      {detail.decision.reason && (
                        <div>Gerekçe: {DECISION_REASON_LABEL[detail.decision.reason]}</div>
                      )}
                      {detail.decision.note && <div>Not: {detail.decision.note}</div>}
                      <div>Hekim: {detail.decision.physician.fullName}</div>
                      <div>Tarih: {formatDateTime(detail.decision.decidedAt)}</div>
                      {detail.decision.timeToDecisionMs != null && (
                        <div>
                          İnceleme Süresi:{' '}
                          {formatNumber(Math.round(detail.decision.timeToDecisionMs / 100) / 10)} sn
                        </div>
                      )}
                    </div>
                  </Alert>

                  {detail.decision.notification && (
                    <Card bg="light" className="border">
                      <Card.Body className="py-2 px-3">
                        <div className="d-flex justify-content-between align-items-center mb-1">
                          <strong className="small">Simüle Edilmiş Hasta SMS</strong>
                          <Badge bg="secondary">{NOTIFICATION_TEMPLATE_LABEL[detail.decision.notification.template]}</Badge>
                        </div>
                        <p className="small mb-1">"{detail.decision.notification.message}"</p>
                        <div className="text-muted" style={{ fontSize: '0.72rem' }}>
                          Nötr bilgilendirme kuralı: Mesajda kesin tanı veya tahlil değeri yer almaz.
                        </div>
                      </Card.Body>
                    </Card>
                  )}
                </>
              ) : !pred ? (
                <Alert variant="secondary" className="small">
                  Karar verebilmek için önce model tahmini üretilmelidir.
                </Alert>
              ) : user?.role !== 'PHYSICIAN' ? (
                <Alert variant="info" className="small">
                  Yalnızca hekim rolündeki kullanıcılar klinik karar verebilir (şu anki rol: Yönetici).
                </Alert>
              ) : (
                <Form onSubmit={handleSubmitDecision}>
                  <Form.Group className="mb-3">
                    <Form.Label className="small fw-semibold">Karar Türü</Form.Label>
                    <Form.Select
                      value={decisionType}
                      onChange={(e) => handleDecisionTypeChange(e.target.value as DecisionType)}
                    >
                      <option value="APPROVE">Onayla (Top-3 Öneriden Seç)</option>
                      <option value="OVERRIDE">Değiştir / Override (Başka Bölüm)</option>
                      <option value="REJECT">Reddet / Ek Veri İste</option>
                    </Form.Select>
                  </Form.Group>

                  {decisionType === 'APPROVE' && (
                    <Form.Group className="mb-3">
                      <Form.Label className="small fw-semibold">Top-3 Öneriden Bölüm Seçin</Form.Label>
                      <Form.Select
                        value={selectedSpecialtyId}
                        onChange={(e) => setSelectedSpecialtyId(Number(e.target.value))}
                        required
                      >
                        {pred.items.map((it) => (
                          <option key={it.specialtyId} value={it.specialtyId}>
                            #{it.rank} {it.specialty.nameTr} ({formatPct(it.probability)})
                          </option>
                        ))}
                      </Form.Select>
                    </Form.Group>
                  )}

                  {decisionType === 'OVERRIDE' && (
                    <Form.Group className="mb-3">
                      <Form.Label className="small fw-semibold">Yönlendirilecek Bölüm</Form.Label>
                      <Form.Select
                        value={selectedSpecialtyId}
                        onChange={(e) => setSelectedSpecialtyId(Number(e.target.value))}
                        required
                      >
                        {overrideOptions.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.nameTr}
                          </option>
                        ))}
                      </Form.Select>
                    </Form.Group>
                  )}

                  <Form.Group className="mb-3">
                    <Form.Label className="small fw-semibold">
                      Gerekçe Kodu {reasonRequired ? <span className="text-danger">*</span> : '(Opsiyonel)'}
                    </Form.Label>
                    <Form.Select
                      value={reason}
                      onChange={(e) => setReason(e.target.value as DecisionReason | '')}
                      required={reasonRequired}
                    >
                      <option value="">Seçiniz...</option>
                      {(Object.keys(DECISION_REASON_LABEL) as DecisionReason[]).map((key) => (
                        <option key={key} value={key}>
                          {DECISION_REASON_LABEL[key]}
                        </option>
                      ))}
                    </Form.Select>
                    {reasonRequired && (
                      <Form.Text className="text-warning-emphasis">
                        {isManualReview && decisionType === 'APPROVE'
                          ? 'Manuel inceleme gerektiren vakada onay için gerekçe seçilmelidir.'
                          : '"Değiştir" ve "Reddet / Ek Veri İste" kararlarında gerekçe seçilmelidir.'}
                      </Form.Text>
                    )}
                  </Form.Group>

                  <Form.Group className="mb-3">
                    <Form.Label className="small fw-semibold">Hekim Notu (Opsiyonel)</Form.Label>
                    <Form.Control
                      as="textarea"
                      rows={3}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      maxLength={1000}
                      placeholder="Klinik gözlem veya takip notu..."
                    />
                  </Form.Group>

                  <Button
                    type="submit"
                    variant={decisionType === 'REJECT' ? 'danger' : 'success'}
                    className="w-100"
                    disabled={submittingDecision}
                  >
                    {submittingDecision ? (
                      <>
                        <Spinner size="sm" className="me-2" /> Kaydediliyor...
                      </>
                    ) : (
                      'Kararı Onayla ve Kaydet'
                    )}
                  </Button>
                </Form>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
};
