import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children, adminOnly = false }) {
  const { isAuthenticated, isAdmin, sessionReady } = useAuth();
  const location = useLocation();

  if (import.meta.env.DEV) {
    console.debug('[ProtectedRoute]', {
      pathname: location.pathname,
      adminOnly,
      isAuthenticated,
      isAdmin,
      sessionReady,
    });
  }

  if (!sessionReady) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-[#8B1E3F] border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) {
    const requestedPath = `${location.pathname}${location.search}${location.hash}`;
    const target = adminOnly
      ? `/admin/login?redirect=${encodeURIComponent(requestedPath)}`
      : '/login';
    if (import.meta.env.DEV) {
      console.debug('[ProtectedRoute] Unauthenticated redirect ->', target);
    }
    return (
      <Navigate
        to={target}
        state={{ from: requestedPath }}
        replace
      />
    );
  }

  if (adminOnly && !isAdmin) {
    if (import.meta.env.DEV) {
      console.debug('[ProtectedRoute] Customer blocked from admin route -> /');
    }
    return <Navigate to="/" replace />;
  }

  if (!adminOnly && isAdmin) {
    if (import.meta.env.DEV) {
      console.debug('[ProtectedRoute] Admin redirected from customer route -> /admin/dashboard');
    }
    return <Navigate to="/admin/dashboard" replace />;
  }

  return children;
}
