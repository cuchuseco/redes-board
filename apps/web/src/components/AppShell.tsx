import { useState, type ReactNode } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { isEmulatorMode } from '../lib/firebase';
import { ROLE_LABELS } from '../lib/format';
import { Link, useLocation } from '../lib/router';
import {
  BoardIcon,
  BrandMark,
  ClientsIcon,
  CloseIcon,
  KeyIcon,
  LogOutIcon,
  MenuIcon,
  TeamIcon
} from './Icons';

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return 'RB';
  }
  if (parts.length === 1) {
    return parts[0]!.slice(0, 2).toUpperCase();
  }
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

export function AppShell({ children }: { children: ReactNode }) {
  const { member, signOutUser } = useAuth();
  const { route } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  const isBoardActive = route.name === 'board' || route.name === 'initiative_detail';

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Saltar al contenido
      </a>

      <header className="mobile-topbar">
        <Link to="/" className="sidebar-brand" style={{ padding: 0 }}>
          <span className="sidebar-brand-mark">
            <BrandMark size={16} />
          </span>
          <span>redes-board</span>
        </Link>
        <button
          type="button"
          className="btn btn-ghost btn-icon"
          aria-label="Abrir menú de navegación"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(true)}
        >
          <MenuIcon />
        </button>
      </header>

      {menuOpen && (
        <div
          className="sidebar-backdrop"
          aria-hidden="true"
          onClick={closeMenu}
        />
      )}

      <aside className={`sidebar${menuOpen ? ' open' : ''}`} aria-label="Navegación principal">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingRight: '0.5rem'
          }}
        >
          <Link to="/" className="sidebar-brand" onClick={closeMenu}>
            <span className="sidebar-brand-mark">
              <BrandMark size={16} />
            </span>
            <span>redes-board</span>
          </Link>
          {menuOpen && (
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              aria-label="Cerrar menú"
              onClick={closeMenu}
            >
              <CloseIcon />
            </button>
          )}
        </div>

        <nav className="sidebar-nav">
          <Link
            to="/"
            className={`nav-item${isBoardActive ? ' active' : ''}`}
            onClick={closeMenu}
          >
            <BoardIcon size={17} />
            <span>Tablero</span>
          </Link>
          <Link
            to="/clients"
            className={`nav-item${route.name === 'clients' ? ' active' : ''}`}
            onClick={closeMenu}
          >
            <ClientsIcon size={17} />
            <span>Clientes</span>
          </Link>

          <div className="sidebar-section-label">Configuración</div>
          <Link
            to="/settings/mcp"
            className={`nav-item${route.name === 'settings_mcp' ? ' active' : ''}`}
            onClick={closeMenu}
          >
            <KeyIcon size={17} />
            <span>Conexión MCP</span>
          </Link>
          {member?.role === 'admin' && (
            <Link
              to="/settings/team"
              className={`nav-item${route.name === 'settings_team' ? ' active' : ''}`}
              onClick={closeMenu}
            >
              <TeamIcon size={17} />
              <span>Equipo</span>
            </Link>
          )}
        </nav>

        <div className="sidebar-footer">
          {isEmulatorMode && <span className="env-pill">Emulador local</span>}
          {member && (
            <div className="user-row">
              <span className="user-avatar" aria-hidden="true">
                {initialsOf(member.name)}
              </span>
              <div className="user-meta">
                <div className="user-name">{member.name}</div>
                <div className="user-role">{ROLE_LABELS[member.role]}</div>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                title="Cerrar sesión"
                aria-label="Cerrar sesión"
                onClick={() => void signOutUser()}
              >
                <LogOutIcon size={16} />
              </button>
            </div>
          )}
        </div>
      </aside>

      <main id="main-content" className="app-main" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
