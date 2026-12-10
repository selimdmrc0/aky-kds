import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { Navbar } from './components/Navbar';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { CaseDetailPage } from './pages/CaseDetailPage';
import { LoginPage } from './pages/LoginPage';
import { PhysicianCasesPage } from './pages/PhysicianCasesPage';
import { PublicUploadPlaceholderPage } from './pages/PublicUploadPlaceholderPage';

const HomeRedirect: React.FC = () => {
  const { user, token } = useAuth();
  if (!token || !user) {
    return <Navigate to="/giris" replace />;
  }
  return <Navigate to={user.role === 'ADMIN' ? '/yonetici' : '/hekim'} replace />;
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Navbar />
        <Routes>
          <Route path="/giris" element={<LoginPage />} />
          <Route
            path="/hekim"
            element={
              <ProtectedRoute allowedRoles={['PHYSICIAN', 'ADMIN']}>
                <PhysicianCasesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/hekim/vaka/:id"
            element={
              <ProtectedRoute allowedRoles={['PHYSICIAN', 'ADMIN']}>
                <CaseDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/yonetici"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <AdminDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route path="/tahlil-yukle" element={<PublicUploadPlaceholderPage />} />
          <Route path="*" element={<HomeRedirect />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
