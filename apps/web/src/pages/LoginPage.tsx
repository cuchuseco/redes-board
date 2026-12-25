import { useState } from 'react';
import {
  AlertTriangleIcon,
  BrandMark,
  CheckIcon,
  CopyIcon,
  GoogleIcon,
  LogOutIcon,
  RefreshIcon
} from '../components/Icons';
import { useAuth } from '../contexts/AuthContext';
import { allowedEmailDomain, isEmulatorMode } from '../lib/firebase';

export function LoginPage() {
  const {
    authStatus,
    firebaseUser,
    unauthorizedReason,
    errorMessage,
    signInWithGoogle,
    signOutUser,
    retryAuth
  } = useAuth();
  const [signingIn, setSigningIn] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);

  const handleLogin = async () => {
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } finally {
      setSigningIn(false);
    }
  };

  const handleCopyUid = async () => {
    if (!firebaseUser?.uid) {
      return;
    }
    try {
      await navigator.clipboard.writeText(firebaseUser.uid);
      setCopiedUid(true);
      window.setTimeout(() => setCopiedUid(false), 1800);
    } catch {
      // Clipboard may be blocked in insecure contexts
    }
  };

  return (
    <main className="login-page">
      <div className="login-panel">
        <div className="login-brand">
          <span className="login-brand-mark">
            <BrandMark size={20} />
          </span>
          <div>
            <h1 style={{ fontSize: 'var(--text-xl)' }}>redes-board</h1>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
              Tablero operativo interno
            </div>
          </div>
        </div>

        <p className="login-description">
          Seguimiento centralizado de campañas de Paid Media y Redes Orgánicas. Ingresá con tu
          cuenta de Google habilitada por el equipo.
        </p>

        {errorMessage && (
          <div className="alert alert-danger" role="alert" style={{ marginBottom: 0 }}>
            <div className="alert-content">
              <AlertTriangleIcon size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{errorMessage}</span>
            </div>
            {authStatus === 'error' && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={retryAuth}>
                <RefreshIcon size={13} />
                <span>Reintentar</span>
              </button>
            )}
          </div>
        )}

        {authStatus === 'unauthorized' && firebaseUser ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            <div className="alert alert-warning" role="alert" style={{ marginBottom: 0 }}>
              <div className="alert-content">
                <AlertTriangleIcon size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <strong>Tu cuenta no tiene acceso al tablero.</strong>
                  <p style={{ marginTop: 4 }}>
                    {unauthorizedReason === 'domain' && allowedEmailDomain
                      ? `Solo se permiten correos del dominio @${allowedEmailDomain}.`
                      : unauthorizedReason === 'inactive'
                        ? 'Tu usuario se encuentra desactivado. Contactá a un administrador para reactivarlo.'
                        : 'Pedile a un administrador que te dé de alta en Configuración → Equipo compartiendo este UID:'}
                  </p>
                </div>
              </div>
            </div>

            <div className="login-uid-box">
              <span className="mono" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {firebaseUser.uid}
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void handleCopyUid()}
              >
                {copiedUid ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
                <span>{copiedUid ? 'Copiado' : 'Copiar UID'}</span>
              </button>
            </div>

            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
              Sesión iniciada como <strong>{firebaseUser.email || firebaseUser.uid}</strong>.
            </p>

            <button
              type="button"
              className="btn btn-secondary login-google-btn"
              onClick={() => void signOutUser()}
            >
              <LogOutIcon size={16} />
              <span>Cerrar sesión</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="btn btn-secondary login-google-btn"
            disabled={signingIn || authStatus === 'loading'}
            onClick={() => void handleLogin()}
          >
            <GoogleIcon size={18} />
            <span>{signingIn ? 'Abriendo Google…' : 'Ingresar con Google'}</span>
          </button>
        )}

        <div className="login-footer-note">
          {allowedEmailDomain
            ? `Acceso restringido a cuentas @${allowedEmailDomain} habilitadas.`
            : 'Acceso exclusivo para miembros activos del equipo.'}
          {isEmulatorMode && (
            <div style={{ marginTop: 4, color: 'var(--color-warning)' }}>
              Conectado a Firebase Emulator Suite local.
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
