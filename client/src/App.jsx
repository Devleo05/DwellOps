import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import { AuthProvider, useAuth } from './hooks/useAuth.jsx';
import CreateRequestPage from './pages/CreateRequestPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import RequestDetailPage from './pages/RequestDetailPage.jsx';
import RequestsListPage from './pages/RequestsListPage.jsx';

function GuestOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) {
    return (
      <Navigate
        to={user.role === 'manager' ? '/dashboard' : '/requests'}
        replace
      />
    );
  }
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <div className="ambient-grid" aria-hidden="true" />
      <BrowserRouter>
        <Routes>
          <Route
            path="/login"
            element={
              <GuestOnly>
                <LoginPage />
              </GuestOnly>
            }
          />
          <Route
            path="/register"
            element={
              <GuestOnly>
                <RegisterPage />
              </GuestOnly>
            }
          />

          <Route
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route path="/requests" element={<RequestsListPage />} />
            <Route
              path="/requests/new"
              element={
                <ProtectedRoute roles={['tenant']}>
                  <CreateRequestPage />
                </ProtectedRoute>
              }
            />
            <Route path="/requests/:id" element={<RequestDetailPage />} />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute roles={['manager']}>
                  <DashboardPage />
                </ProtectedRoute>
              }
            />
          </Route>

          <Route path="*" element={<Navigate to="/requests" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
