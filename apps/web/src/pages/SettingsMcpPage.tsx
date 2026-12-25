import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangleIcon,
  CheckIcon,
  CopyIcon,
  KeyIcon,
  RefreshIcon
} from '../components/Icons';
import { getDefaultMcpUrl } from '../lib/firebase';
import { formatDateTime } from '../lib/format';
import { buildIdeSnippet, type SnippetIde } from '../lib/mcpSnippets';
import {
  createPersonalToken,
  listMyTokens,
  revokePersonalToken,
  type CreatedPersonalToken,
  type PersonalTokenItem
} from '../lib/tokensApi';

const IDE_TABS: SnippetIde[] = ['claude-code', 'cursor', 'antigravity'];

export function SettingsMcpPage() {
  const [tokens, setTokens] = useState<PersonalTokenItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create token state
  const [label, setLabel] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [creating, setCreating] = useState(false);
  const [revealed, setRevealed] = useState<CreatedPersonalToken | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);

  // Revoke confirmation state
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  // Snippets state
  const [activeIde, setActiveIde] = useState<SnippetIde>('claude-code');
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  const mcpUrl = getDefaultMcpUrl();
  const snippet = buildIdeSnippet(activeIde, mcpUrl);

  const loadTokens = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const items = await listMyTokens();
      setTokens(items);
    } catch {
      setError('No se pudieron cargar tus tokens. Verificá que Cloud Functions esté accesible.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTokens();
  }, [loadTokens]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = label.trim();
    if (!trimmed) {
      setError('Ingresá una etiqueta para identificar este token.');
      return;
    }
    setError(null);
    setCreating(true);
    try {
      const expiresAtIso = expiryDate
        ? new Date(`${expiryDate}T23:59:59Z`).toISOString()
        : null;
      const created = await createPersonalToken({
        label: trimmed,
        expiresAt: expiresAtIso
      });
      setRevealed(created);
      setLabel('');
      setExpiryDate('');
      setCopiedToken(false);
      await loadTokens();
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'No se pudo generar el token personal.'
      );
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (tokenId: string) => {
    setError(null);
    setRevokingId(tokenId);
    try {
      await revokePersonalToken(tokenId);
      setConfirmRevokeId(null);
      await loadTokens();
    } catch {
      setError('No se pudo revocar el token. Reintentá en unos segundos.');
    } finally {
      setRevokingId(null);
    }
  };

  const copyText = async (text: string, onDone: (v: boolean) => void) => {
    try {
      await navigator.clipboard.writeText(text);
      onDone(true);
      window.setTimeout(() => onDone(false), 1800);
    } catch {
      setError('No se pudo copiar al portapapeles. Seleccionalo manualmente.');
    }
  };

  return (
    <div className="settings-stack">
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1>Conexión MCP</h1>
          <p className="page-subtitle">
            Generá tokens personales (PAT) para conectar Claude Code, Cursor o Antigravity al
            servidor remoto <span className="mono">redes-board-mcp</span>.
          </p>
        </div>
      </header>

      {error && (
        <div className="alert alert-danger" role="alert" style={{ marginBottom: 0 }}>
          <div className="alert-content">
            <AlertTriangleIcon size={16} />
            <span>{error}</span>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadTokens()}>
            <RefreshIcon size={13} />
            <span>Reintentar</span>
          </button>
        </div>
      )}

      {revealed && (
        <div className="alert alert-warning" role="status" style={{ marginBottom: 0, flexDirection: 'column', alignItems: 'stretch' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem' }}>
            <div className="alert-content">
              <KeyIcon size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Token generado: {revealed.label}</strong>
                <p style={{ marginTop: 2 }}>
                  Copialo ahora y guardalo en tu variable de entorno{' '}
                  <code className="mono">REDES_BOARD_TOKEN</code>. Por seguridad,{' '}
                  <strong>no volverá a mostrarse</strong>.
                </p>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setRevealed(null)}
            >
              Ocultar
            </button>
          </div>
          <div className="token-reveal-box">
            <span className="token-reveal-value">{revealed.token}</span>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => void copyText(revealed.token, setCopiedToken)}
            >
              {copiedToken ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
              <span>{copiedToken ? 'Copiado' : 'Copiar token'}</span>
            </button>
          </div>
        </div>
      )}

      <section className="panel">
        <div className="panel-header">
          <h2>Generar nuevo token</h2>
        </div>
        <form className="panel-body" onSubmit={(e) => void handleCreate(e)}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="pat-label">Etiqueta</label>
              <input
                id="pat-label"
                className="input"
                type="text"
                maxLength={60}
                placeholder="Ej. Claude Code notebook"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="pat-expiry">Vencimiento opcional</label>
              <input
                id="pat-expiry"
                className="input tabular"
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
              />
              <span className="field-hint">Dejalo vacío si no querés vencimiento automático.</span>
            </div>
          </div>
          <div style={{ marginTop: '1rem' }}>
            <button type="submit" className="btn btn-primary" disabled={creating}>
              <KeyIcon size={15} />
              <span>{creating ? 'Generando…' : 'Generar token'}</span>
            </button>
          </div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-header">
          <h2>Mis tokens</h2>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => void loadTokens()}
            disabled={loading}
          >
            <RefreshIcon size={13} />
            <span>Actualizar</span>
          </button>
        </div>

        {loading ? (
          <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div className="skeleton skeleton-line" />
            <div className="skeleton skeleton-line" />
          </div>
        ) : tokens.length === 0 ? (
          <div className="empty-state" style={{ padding: '1.75rem' }}>
            <p>Todavía no generaste tokens personales. Creá uno arriba para conectar tu IDE.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Etiqueta</th>
                  <th>Prefijo</th>
                  <th>Creado</th>
                  <th>Último uso</th>
                  <th>Vence</th>
                  <th>Estado</th>
                  <th style={{ textAlign: 'right' }}>Acción</th>
                </tr>
              </thead>
              <tbody>
                {tokens.map((tok) => {
                  const isRevoked = tok.revokedAt !== null;
                  const isConfirming = confirmRevokeId === tok.tokenId;
                  return (
                    <tr key={tok.tokenId}>
                      <td style={{ fontWeight: 500 }}>{tok.label}</td>
                      <td className="mono">{tok.prefix}…</td>
                      <td className="tabular">{formatDateTime(tok.createdAt)}</td>
                      <td className="tabular">{tok.lastUsedAt ? formatDateTime(tok.lastUsedAt) : 'Nunca'}</td>
                      <td className="tabular">{tok.expiresAt ? formatDateTime(tok.expiresAt) : 'Sin vencimiento'}</td>
                      <td>
                        {isRevoked ? (
                          <span className="badge badge-neutral">Revocado</span>
                        ) : (
                          <span className="badge badge-on_track">Activo</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {isRevoked ? (
                          <span style={{ color: 'var(--color-text-muted)', fontSize: 'var(--text-xs)' }}>
                            {formatDateTime(tok.revokedAt)}
                          </span>
                        ) : isConfirming ? (
                          <div className="cluster-xs" style={{ justifyContent: 'flex-end' }}>
                            <button
                              type="button"
                              className="btn btn-danger-solid btn-sm"
                              disabled={revokingId === tok.tokenId}
                              onClick={() => void handleRevoke(tok.tokenId)}
                            >
                              {revokingId === tok.tokenId ? 'Revocando…' : 'Confirmar'}
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              disabled={revokingId === tok.tokenId}
                              onClick={() => setConfirmRevokeId(null)}
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => setConfirmRevokeId(tok.tokenId)}
                          >
                            Revocar
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>Configuración por IDE</h2>
            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', marginTop: 2 }}>
              Endpoint actual: <code className="mono">{mcpUrl}</code>
            </p>
          </div>
          <div className="segmented" role="tablist" aria-label="Elegir IDE">
            {IDE_TABS.map((ide) => (
              <button
                key={ide}
                type="button"
                role="tab"
                aria-selected={activeIde === ide}
                onClick={() => {
                  setActiveIde(ide);
                  setCopiedSnippet(false);
                }}
              >
                {buildIdeSnippet(ide, mcpUrl).label}
              </button>
            ))}
          </div>
        </div>
        <div className="panel-body">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-secondary)' }}>
              Archivo: <strong>{snippet.fileHint}</strong>
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void copyText(snippet.json, setCopiedSnippet)}
            >
              {copiedSnippet ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
              <span>{copiedSnippet ? 'Snippet copiado' : 'Copiar JSON'}</span>
            </button>
          </div>
          <pre className="code-block">
            <code>{snippet.json}</code>
          </pre>
          <p className="field-hint" style={{ marginTop: '0.75rem' }}>
            {snippet.note}
          </p>
        </div>
      </section>
    </div>
  );
}
