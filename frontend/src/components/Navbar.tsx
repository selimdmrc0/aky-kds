import React from 'react';
import { Badge, Button, Container, Nav, Navbar as BsNavbar } from 'react-bootstrap';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

export const Navbar: React.FC = () => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/giris');
  };

  return (
    <>
      <div className="research-banner py-1 text-center px-3">
        <strong>Araştırma Prototipi (AKY-KDS):</strong> Bu sistem yalnızca karar destek amaçlıdır; kesin tanı ve
        yönlendirme sorumluluğu hekime aittir.
      </div>
      <BsNavbar bg="dark" variant="dark" expand="lg" className="shadow-sm">
        <Container>
          <BsNavbar.Brand as={Link} to={user?.role === 'ADMIN' ? '/yonetici' : '/hekim'}>
            <strong>AKY-KDS</strong>{' '}
            <span className="text-info fs-6 fw-normal">Klinik Karar Destek</span>
          </BsNavbar.Brand>
          <BsNavbar.Toggle aria-controls="akykds-nav" />
          <BsNavbar.Collapse id="akykds-nav">
            <Nav className="me-auto">
              {user && (
                <Nav.Link
                  as={Link}
                  to="/hekim"
                  active={location.pathname.startsWith('/hekim')}
                >
                  Hekim Vakaları
                </Nav.Link>
              )}
              {user?.role === 'ADMIN' && (
                <Nav.Link
                  as={Link}
                  to="/yonetici"
                  active={location.pathname.startsWith('/yonetici')}
                >
                  Yönetici Paneli
                </Nav.Link>
              )}
              <Nav.Link
                as={Link}
                to="/tahlil-yukle"
                active={location.pathname.startsWith('/tahlil-yukle')}
              >
                Tahlil Yükle{' '}
                <Badge bg="warning" text="dark" className="ms-1">
                  Yakında
                </Badge>
              </Nav.Link>
            </Nav>
            {user && (
              <div className="d-flex align-items-center gap-3 text-light">
                <span className="small">
                  {user.fullName}{' '}
                  <Badge bg={user.role === 'ADMIN' ? 'info' : 'secondary'}>
                    {user.role === 'ADMIN' ? 'Yönetici' : 'Hekim'}
                  </Badge>
                </span>
                <Button variant="outline-light" size="sm" onClick={handleLogout}>
                  Çıkış Yap
                </Button>
              </div>
            )}
          </BsNavbar.Collapse>
        </Container>
      </BsNavbar>
    </>
  );
};
