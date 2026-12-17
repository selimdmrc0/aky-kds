import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Badge, Button, Card, Col, Container, Form, Pagination, Row, Spinner, Table } from 'react-bootstrap';
import { Link, useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { NewCaseModal } from '../components/NewCaseModal';
import { CaseListItem } from '../types/api';
import {
  CASE_STATUS_LABEL,
  DECISION_TYPE_LABEL,
  formatPct,
  PREDICTION_STATUS_LABEL,
  SEX_LABEL,
} from '../utils/labels';

export const PhysicianCasesPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const [cases, setCases] = useState<CaseListItem[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const PAGE_SIZE = 25;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [predFilter, setPredFilter] = useState('');
  const [search, setSearch] = useState('');
  const [predictingId, setPredictingId] = useState<string | null>(null);
  const [showNewModal, setShowNewModal] = useState(false);

  // Arama kutusu her tuşta istek atmasın: yazmayı bıraktıktan 300 ms sonra ara.
  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const abortRef = useRef<AbortController | null>(null);

  const loadCases = useCallback(async () => {
    // Önceki istek hâlâ sürüyorsa iptal et; geç gelen eski yanıt yeni sonucu ezmesin.
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);
    try {
      const data = await api.getCases(
        {
          status: statusFilter || undefined,
          predictionStatus: predFilter || undefined,
          search: debouncedSearch || undefined,
          page,
          pageSize: PAGE_SIZE,
        },
        controller.signal,
      );
      setCases(data.items);
      setTotal(data.total);
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(err instanceof ApiError ? err.message : 'Vakalar yüklenemedi.');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [statusFilter, predFilter, debouncedSearch, page]);

  // Filtre değişince ilk sayfaya dön.
  useEffect(() => {
    setPage(1);
  }, [statusFilter, predFilter, debouncedSearch]);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  useEffect(() => {
    void loadCases();
    return () => abortRef.current?.abort();
  }, [loadCases]);

  const handlePredict = async (caseId: string) => {
    setPredictingId(caseId);
    setError(null);
    try {
      await api.predictCase(caseId);
      await loadCases();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Model tahmini üretilemedi.');
    } finally {
      setPredictingId(null);
    }
  };

  return (
    <Container className="py-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <h3 className="mb-0">{isAdmin ? 'Tüm Vakalar' : 'Vaka Kuyruğum'}</h3>
          <div className="text-muted small">
            {isAdmin
              ? 'Tüm hekimlere atanmış sentetik vakalar, model ön değerlendirmeleri ve karar durumu'
              : 'Size atanmış sentetik vakalar, model ön değerlendirmeleri ve karar durumu'}
          </div>
        </div>
        <Button variant="primary" onClick={() => setShowNewModal(true)}>
          + Yeni Sentetik Vaka Ekle
        </Button>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}

      <Card className="shadow-sm border-0 mb-3">
        <Card.Body>
          <Row className="g-2 align-items-end">
            <Col md={3}>
              <Form.Label className="small text-muted mb-1">Vaka Durumu</Form.Label>
              <Form.Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">Tümü</option>
                <option value="PENDING_PREDICTION">Tahmin Bekliyor</option>
                <option value="AWAITING_DECISION">Hekim Onayı Bekliyor</option>
                <option value="DECIDED">Karar Verildi</option>
              </Form.Select>
            </Col>
            <Col md={3}>
              <Form.Label className="small text-muted mb-1">Model Durumu</Form.Label>
              <Form.Select value={predFilter} onChange={(e) => setPredFilter(e.target.value)}>
                <option value="">Tümü</option>
                <option value="AUTO_SUGGESTION">Otomatik Öneri</option>
                <option value="MANUAL_REVIEW">Manuel İnceleme</option>
              </Form.Select>
            </Col>
            <Col md={4}>
              <Form.Label className="small text-muted mb-1">Protokol No Ara</Form.Label>
              <Form.Control
                type="text"
                placeholder="Örn: AKY-2026-0002"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </Col>
            <Col md={2} className="d-grid">
              <Button variant="outline-secondary" onClick={() => void loadCases()}>
                Yenile
              </Button>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      <Card className="shadow-sm border-0">
        <Card.Body className="p-0">
          {loading ? (
            <div className="text-center py-5">
              <Spinner animation="border" />
            </div>
          ) : cases.length === 0 ? (
            <div className="text-center py-5 text-muted">Filtreye uyan vaka bulunamadı.</div>
          ) : (
            <Table hover responsive className="mb-0 align-middle">
              <thead className="table-light">
                <tr>
                  <th>Protokol</th>
                  <th>Yaş / Cinsiyet</th>
                  <th>Tahlil Özeti</th>
                  <th>Durum</th>
                  <th>Model Önerisi (Top-1)</th>
                  {isAdmin && <th>Atanan Hekim</th>}
                  <th>Hekim Kararı</th>
                  <th className="text-end">İşlem</th>
                </tr>
              </thead>
              <tbody>
                {cases.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <Link to={`/hekim/vaka/${c.id}`} className="fw-semibold text-decoration-none">
                        {c.patient.protocolNo}
                      </Link>
                    </td>
                    <td>
                      {c.ageAtCase} / {SEX_LABEL[c.patient.sex]}
                    </td>
                    <td>
                      <span className="me-2">{c.labCount} tahlil</span>
                      {c.criticalCount > 0 && (
                        <Badge bg="danger" className="me-1">
                          {c.criticalCount} Kritik
                        </Badge>
                      )}
                      {c.abnormalCount > c.criticalCount && (
                        <Badge bg="warning" text="dark">
                          {c.abnormalCount - c.criticalCount} Anormal
                        </Badge>
                      )}
                      {c.abnormalCount === 0 && <Badge bg="success">Normal</Badge>}
                    </td>
                    <td>
                      <Badge
                        bg={
                          c.status === 'DECIDED'
                            ? 'success'
                            : c.status === 'AWAITING_DECISION'
                              ? 'primary'
                              : 'secondary'
                        }
                      >
                        {CASE_STATUS_LABEL[c.status]}
                      </Badge>
                    </td>
                    <td>
                      {c.prediction ? (
                        <div>
                          <span className="fw-semibold">
                            {c.prediction.top1?.specialty.nameTr ?? '-'}
                          </span>{' '}
                          <span className="text-muted small">
                            ({formatPct(c.prediction.topConfidence)})
                          </span>
                          <div>
                            <Badge
                              bg={
                                c.prediction.status === 'AUTO_SUGGESTION'
                                  ? 'info'
                                  : 'warning'
                              }
                              text={c.prediction.status === 'AUTO_SUGGESTION' ? undefined : 'dark'}
                            >
                              {PREDICTION_STATUS_LABEL[c.prediction.status]}
                            </Badge>
                          </div>
                        </div>
                      ) : (
                        <span className="text-muted small">Henüz tahmin yok</span>
                      )}
                    </td>
                    {isAdmin && (
                      <td className="small">
                        {c.assignedPhysician?.fullName ?? <span className="text-danger">Atanmamış</span>}
                      </td>
                    )}
                    <td>
                      {c.decision ? (
                        <div className="small">
                          <strong>{DECISION_TYPE_LABEL[c.decision.type]}</strong>
                          {c.decision.selectedSpecialty && (
                            <div className="text-muted">{c.decision.selectedSpecialty.nameTr}</div>
                          )}
                        </div>
                      ) : (
                        <span className="text-muted small">-</span>
                      )}
                    </td>
                    <td className="text-end">
                      <div className="d-flex justify-content-end gap-2">
                        {!c.prediction && (
                          <Button
                            size="sm"
                            variant="outline-primary"
                            disabled={predictingId === c.id}
                            onClick={() => void handlePredict(c.id)}
                          >
                            {predictingId === c.id ? 'Üretiliyor...' : 'Tahmin Üret'}
                          </Button>
                        )}
                        <Link to={`/hekim/vaka/${c.id}`} className="btn btn-sm btn-primary">
                          İncele
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card.Body>
        {total > 0 && (
          <Card.Footer className="bg-white d-flex justify-content-between align-items-center small text-muted">
            <span>
              Toplam {total} vaka · Sayfa {page} / {pageCount}
            </span>
            {pageCount > 1 && (
              <Pagination size="sm" className="mb-0">
                <Pagination.Prev disabled={page <= 1} onClick={() => setPage(page - 1)} />
                <Pagination.Next disabled={page >= pageCount} onClick={() => setPage(page + 1)} />
              </Pagination>
            )}
          </Card.Footer>
        )}
      </Card>

      <NewCaseModal
        show={showNewModal}
        onHide={() => setShowNewModal(false)}
        onCreated={(id, predictionError) => {
          setShowNewModal(false);
          navigate(`/hekim/vaka/${id}`, { state: { predictionError: predictionError ?? null } });
        }}
      />
    </Container>
  );
};
