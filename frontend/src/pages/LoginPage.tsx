import React, { useState } from 'react';
import { Alert, Button, Card, Col, Container, Form, Row, Spinner } from 'react-bootstrap';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { ApiError } from '../api/client';

export const LoginPage: React.FC = () => {
  const { login, sessionExpired } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('hekim@akykds.local');
  const [password, setPassword] = useState('Hekim123!');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const user = await login(email.trim(), password);
      navigate(user.role === 'ADMIN' ? '/yonetici' : '/hekim', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Giriş yapılamadı.');
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (demoEmail: string, demoPass: string) => {
    setEmail(demoEmail);
    setPassword(demoPass);
    setError(null);
  };

  return (
    <Container className="py-5">
      <Row className="justify-content-center">
        <Col md={6} lg={5}>
          <Card className="shadow-sm border-0">
            <Card.Body className="p-4">
              <h3 className="mb-1">AKY-KDS Giriş</h3>
              <p className="text-muted small mb-4">
                Anormal Kan Tahlili Sonuçları İçin Klinik Karar Destek Sistemi
              </p>

              {sessionExpired && !error && (
                <Alert variant="warning">Oturumunuzun süresi doldu. Lütfen yeniden giriş yapın.</Alert>
              )}
              {error && <Alert variant="danger">{error}</Alert>}

              <Form onSubmit={handleSubmit}>
                <Form.Group className="mb-3" controlId="loginEmail">
                  <Form.Label>E-posta</Form.Label>
                  <Form.Control
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    placeholder="ornek@akykds.local"
                  />
                </Form.Group>

                <Form.Group className="mb-3" controlId="loginPassword">
                  <Form.Label>Parola</Form.Label>
                  <Form.Control
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </Form.Group>

                <Button type="submit" variant="primary" className="w-100" disabled={loading}>
                  {loading ? (
                    <>
                      <Spinner size="sm" className="me-2" /> Giriş yapılıyor...
                    </>
                  ) : (
                    'Giriş Yap'
                  )}
                </Button>
              </Form>

              <hr className="my-4" />

              <div className="small text-muted mb-2">Hızlı Sentetik Demo Hesapları:</div>
              <div className="d-grid gap-2">
                <Button
                  variant="outline-secondary"
                  size="sm"
                  onClick={() => fillDemo('hekim@akykds.local', 'Hekim123!')}
                >
                  Hekim 1: hekim@akykds.local / Hekim123!
                </Button>
                <Button
                  variant="outline-secondary"
                  size="sm"
                  onClick={() => fillDemo('hekim2@akykds.local', 'Hekim123!')}
                >
                  Hekim 2: hekim2@akykds.local / Hekim123!
                </Button>
                <Button
                  variant="outline-info"
                  size="sm"
                  onClick={() => fillDemo('yonetici@akykds.local', 'Admin123!')}
                >
                  Yönetici: yonetici@akykds.local / Admin123!
                </Button>
              </div>

              <div className="text-center mt-4">
                <Link to="/tahlil-yukle" className="small text-decoration-none">
                  Tahlil Yükle Modülü (Yakında) →
                </Link>
              </div>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
};
