import { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '@hooks';
import { LazyWrapper, LoadingSpinner } from '@components/UI';

/**
 * Wrapper de rota que verifica autenticação e roles
 * @param {Object} props
 * @param {boolean} props.auth - Se a rota requer autenticação
 * @param {Array} props.roles - Roles permitidos para a rota
 * @param {React.ComponentType} props.element - Componente lazy da rota
 */
const RouteWrapper = ({ auth = true, roles = [], element: Component }) => {
  const { isAuthenticated, roles: userRoles, loading } = useAuth();
  const location = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  if (loading) {
    return <LoadingSpinner />;
  }

  // Verificar autenticação
  if (auth && !isAuthenticated) {
    return <Navigate to="/signIn" replace />;
  }

  // Verificar roles
  if (auth && roles.length > 0) {
    const hasRole = userRoles.some((role) => roles.includes(role?.name || role));

    if (!hasRole) {
      return <Navigate to="/" replace />;
    }
  }

  return (
    <LazyWrapper>
      <Component />
    </LazyWrapper>
  );
};

export default RouteWrapper;
