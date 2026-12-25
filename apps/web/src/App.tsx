import { useEffect } from 'react';
import { AppShell } from './components/AppShell';
import { useAuth } from './contexts/AuthContext';
import { Link, useLocation, useNavigate } from './lib/router';
import { BoardPage } from './pages/BoardPage';
import { ClientsPage } from './pages/ClientsPage';
import { InitiativeDetailPage } from './pages/InitiativeDetailPage';
import { LoginPage } from './pages/LoginPage';
import { SettingsMcpPage } from './pages/SettingsMcpPage';
import { SettingsTeamPage } from './pages/SettingsTeamPage';

export function App() {
  const { authStatus } = useAuth();
  const { route } = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (authStatus === 'authenticated' && route.name === 'login') {
      navigate('/', { replace: true });
    } else if (
      (authStatus === 'unauthenticated' ||
        authStatus === 'unauthorized' ||
        authStatus === 'error') &&
      route.name !== 'login'
    ) {
      navigate('/login', { replace: true });
    }
  }, [authStatus, route.name, navigate]);

  if (authStatus === 'loading') {
    return (
      <div className="login-page" aria-busy="true" aria-label="Verificando sesión">
        <div className="login-panel" style={{ gap: '0.875rem' }}>
          <div className="skeleton skeleton-title" style={{ width: '55%' }} />
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line" style={{ width: '80%' }} />
          <div className="skeleton" style={{ height: '42px', marginTop: '0.5rem' }} />
        </div>
      </div>
    );
  }

  if (authStatus !== 'authenticated') {
    return <LoginPage />;
  }

  let content = <BoardPage />;
  if (route.name === 'initiative_detail') {
    content = <InitiativeDetailPage initiativeId={route.initiativeId} />;
  } else if (route.name === 'clients') {
    content = <ClientsPage />;
  } else if (route.name === 'settings_mcp') {
    content = <SettingsMcpPage />;
  } else if (route.name === 'settings_team') {
    content = <SettingsTeamPage />;
  } else if (route.name === 'not_found') {
    content = (
      <div className="panel">
        <div className="empty-state">
          <h1>Página no encontrada</h1>
          <p>La ruta solicitada no existe en redes-board.</p>
          <Link to="/" className="btn btn-primary">
            Volver al tablero
          </Link>
        </div>
      </div>
    );
  }

  return <AppShell>{content}</AppShell>;
}
