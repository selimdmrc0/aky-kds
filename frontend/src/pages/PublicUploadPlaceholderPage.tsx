import React from 'react';
import { Alert, Badge, Card, Col, Container, Row } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

export const PublicUploadPlaceholderPage: React.FC = () => {
  const { user } = useAuth();

  return (
    <Container className="py-5">
      <Row className="justify-content-center">
        <Col lg={8}>
          <Card className="shadow-sm border-0">
            <Card.Body className="p-4 p-md-5">
              <div className="d-flex align-items-center gap-2 mb-3">
                <Badge bg="warning" text="dark" className="fs-6">
                  Yakında · Aşama 5
                </Badge>
                <span className="text-muted small">Hafta 13 Planlı Modül</span>
              </div>
              <h2 className="mb-3">Halka Açık Tahlil Yükleme ve Ön Değerlendirme Modülü</h2>
              <p className="text-muted">
                Bu modül bir sonraki geliştirme aşamasında (Aşama 5) devreye alınacaktır. Hastaların veya ön
                değerlendirme kullanıcılarının standart kan tahlili değerlerini yükleyip güvenli hekim
                inceleme kuyruğuna iletebilmesi için tasarlanmaktadır.
              </p>

              <Alert variant="info" className="my-4">
                <strong>Planlanan Özellikler:</strong>
                <ul className="mb-0 mt-2">
                  <li>PDF / JSON kan tahlili ayrıştırma ve otomatik birim normalize etme</li>
                  <li>KVKK uyumlu anonim protokol numarası üretimi ve açık rıza onayı</li>
                  <li>Nötr bilgilendirme mesajı ve hekim kuyruğuna güvenli aktarım</li>
                  <li>Doğrudan teşhis yerine yalnızca ön değerlendirme ve hekim onayı</li>
                </ul>
              </Alert>

              <div className="d-flex flex-wrap gap-2">
                {user ? (
                  <Link
                    to={user.role === 'ADMIN' ? '/yonetici' : '/hekim'}
                    className="btn btn-primary"
                  >
                    {user.role === 'ADMIN' ? 'Yönetici Paneline Dön' : 'Hekim Vaka Kuyruğuna Dön'}
                  </Link>
                ) : (
                  <Link to="/giris" className="btn btn-primary">
                    Giriş Ekranına Dön
                  </Link>
                )}
              </div>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
};
