import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Container,
  Form,
  Row,
  Spinner,
  Table,
} from 'react-bootstrap';
import { api, ApiError } from '../api/client';
import { AdminStatsDto, AuditLogDto, AuditVerifyResultDto, DecisionReason } from '../types/api';
import { DECISION_REASON_LABEL, formatDateTime, formatPct } from '../utils/labels';

export const AdminDashboardPage: React.FC = () => {
  const [stats, setStats] = useState<AdminStatsDto | null>(null);
  const [logs, setLogs] = useState<AuditLogDto[]>([]);
  const [actionFilter, setActionFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<AuditVerifyResultDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, l] = await Promise.all([
        api.getAdminStats(),
        api.getAuditLogs({ limit: 100, action: actionFilter.trim() || undefined }),
      ]);
      setStats(s);
      setLogs(l);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Yönetici verileri yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, [actionFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleVerifyChain = async () => {
    setVerifying(true);
    setError(null);
    try {
      const res = await api.verifyAuditLogs();
      setVerifyResult(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Hash zinciri doğrulanamadı.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <Container className="py-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <h3 className="mb-0">Yönetici Paneli &amp; Denetim İzi</h3>
          <div className="text-muted small">
            Vaka/karar istatistikleri, otomasyon yanlılığı göstergeleri ve değiştirilemez SHA-256 denetim zinciri
          </div>
        </div>
        <div className="d-flex gap-2">
          <Button variant="outline-primary" onClick={() => void handleVerifyChain()} disabled={verifying}>
            {verifying ? (
              <>
                <Spinner size="sm" className="me-1" /> Doğrulanıyor...
              </>
            ) : (
              'Hash Zincirini Doğrula'
            )}
          </Button>
          <Button variant="outline-secondary" onClick={() => void loadAll()}>
            Yenile
          </Button>
        </div>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}

      {verifyResult && (
        <Alert variant={verifyResult.valid ? 'success' : 'danger'}>
          {verifyResult.valid ? (
            <>
              <strong>Hash Zinciri Doğrulandı:</strong> Toplam <strong>{verifyResult.totalLogs}</strong>{' '}
              denetim kaydının tamamı tutarlı ve değiştirilmemiş.
            </>
          ) : (
            <>
              <strong>Hash Zinciri Bozulması Saptandı!</strong> Kayıt ID:{' '}
              <code>{verifyResult.brokenAtId}</code> (Toplam {verifyResult.totalLogs} kayıt).
            </>
          )}
        </Alert>
      )}

      {loading && !stats ? (
        <div className="text-center py-5">
          <Spinner animation="border" />
        </div>
      ) : (
        stats && (
          <>
            <Row className="g-3 mb-4">
              <Col md={3}>
                <Card className="shadow-sm border-0 h-100">
                  <Card.Body>
                    <div className="text-muted small">Toplam Vaka</div>
                    <div className="fs-2 fw-bold">{stats.cases.total}</div>
                    <div className="small text-muted">
                      Bekleyen: {stats.cases.pendingPrediction + stats.cases.awaitingDecision} ·
                      Kararlı: {stats.cases.decided}
                    </div>
                  </Card.Body>
                </Card>
              </Col>
              <Col md={3}>
                <Card className="shadow-sm border-0 h-100">
                  <Card.Body>
                    <div className="text-muted small">Manuel İnceleme Vakaları</div>
                    <div className="fs-2 fw-bold text-warning-emphasis">
                      {stats.cases.manualReviewPredictions}
                    </div>
                    <div className="small text-muted">Düşük güven / kritik uyarı eşiği</div>
                  </Card.Body>
                </Card>
              </Col>
              <Col md={3}>
                <Card className="shadow-sm border-0 h-100">
                  <Card.Body>
                    <div className="text-muted small">Genel Onay (Approve) Oranı</div>
                    <div className="fs-2 fw-bold text-success">
                      {formatPct(stats.decisions.approvalRate)}
                    </div>
                    <div className="small text-muted">Toplam karar: {stats.decisions.total}</div>
                  </Card.Body>
                </Card>
              </Col>
              <Col md={3}>
                <Card className="shadow-sm border-0 h-100">
                  <Card.Body>
                    <div className="text-muted small">Değiştirme / Red Oranı</div>
                    <div className="fs-2 fw-bold text-primary">
                      {formatPct(stats.decisions.overrideRate)} /{' '}
                      {formatPct(stats.decisions.rejectRate)}
                    </div>
                    <div className="small text-muted">
                      Override: {stats.decisions.byType.OVERRIDE} · Reject:{' '}
                      {stats.decisions.byType.REJECT}
                    </div>
                  </Card.Body>
                </Card>
              </Col>
            </Row>

            <Row className="g-3 mb-4">
              <Col lg={8}>
                <Card className="shadow-sm border-0 h-100">
                  <Card.Header className="bg-white fw-semibold">
                    Hekim Bazlı Karar ve Otomasyon Yanlılığı İzleme
                  </Card.Header>
                  <Card.Body className="p-0">
                    <Table responsive hover className="mb-0 align-middle">
                      <thead className="table-light">
                        <tr>
                          <th>Hekim</th>
                          <th>Toplam</th>
                          <th>Onay / Override / Red</th>
                          <th>Onay Oranı</th>
                          <th>Ort. Süre</th>
                          <th>Durum</th>
                        </tr>
                      </thead>
                      <tbody>
                        {stats.physicians.map((p) => (
                          <tr key={p.physicianId}>
                            <td>
                              <div className="fw-semibold">{p.fullName}</div>
                              <div className="small text-muted">{p.email}</div>
                            </td>
                            <td>{p.totalDecisions}</td>
                            <td>
                              {p.approveCount} / {p.overrideCount} / {p.rejectCount}
                            </td>
                            <td>{formatPct(p.approvalRate)}</td>
                            <td>
                              {p.avgTimeToDecisionMs != null
                                ? `${(p.avgTimeToDecisionMs / 1000).toFixed(1)} sn`
                                : '-'}
                            </td>
                            <td>
                              {p.automationBiasWarning ? (
                                <Badge bg="danger">Otomasyon Yanlılığı Uyarısı</Badge>
                              ) : (
                                <Badge bg="success">Normal</Badge>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </Table>
                  </Card.Body>
                  <Card.Footer className="bg-white small text-muted">
                    Uyarı eşiği: En az 5 karar ve (&gt;%90 onay oranı veya &lt;3.0 sn ortalama karar süresi).
                  </Card.Footer>
                </Card>
              </Col>

              <Col lg={4}>
                <Card className="shadow-sm border-0 h-100">
                  <Card.Header className="bg-white fw-semibold">
                    Karar Gerekçe Dağılımı
                  </Card.Header>
                  <Card.Body>
                    {Object.keys(stats.decisions.reasonCounts).length === 0 ? (
                      <div className="text-muted small">Henüz gerekçe kaydedilmemiş.</div>
                    ) : (
                      <ul className="list-group list-group-flush">
                        {Object.entries(stats.decisions.reasonCounts).map(([code, count]) => (
                          <li
                            key={code}
                            className="list-group-item d-flex justify-content-between align-items-center px-0"
                          >
                            <span className="small">
                              {DECISION_REASON_LABEL[code as DecisionReason] ?? code}
                            </span>
                            <Badge bg="secondary">{count}</Badge>
                          </li>
                        ))}
                      </ul>
                    )}
                  </Card.Body>
                </Card>
              </Col>
            </Row>
          </>
        )
      )}

      <Card className="shadow-sm border-0">
        <Card.Header className="bg-white d-flex flex-wrap justify-content-between align-items-center gap-2">
          <span className="fw-semibold">Denetim Kayıtları (Append-Only Audit Logs)</span>
          <Form.Control
            size="sm"
            style={{ maxWidth: '240px' }}
            placeholder="Eylem filtrele (ör: DECISION)"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
          />
        </Card.Header>
        <Card.Body className="p-0">
          <Table size="sm" responsive hover className="mb-0 align-middle">
            <thead className="table-light">
              <tr>
                <th>ID</th>
                <th>Tarih</th>
                <th>Aktör</th>
                <th>Eylem</th>
                <th>Varlık</th>
                <th>Hash (İlk 16)</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="mono-truncate">{log.id}</td>
                  <td className="small">{formatDateTime(log.createdAt)}</td>
                  <td className="small">{log.actor?.fullName ?? 'Sistem'}</td>
                  <td>
                    <Badge bg="dark">{log.action}</Badge>
                  </td>
                  <td className="small">
                    {log.entityType} <span className="text-muted">({log.entityId.slice(0, 8)}…)</span>
                  </td>
                  <td className="mono-truncate" title={log.hash}>
                    {log.hash.slice(0, 16)}…
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card.Body>
      </Card>
    </Container>
  );
};
