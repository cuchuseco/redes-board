import {
  normalizeSlug,
  type Client,
  type Initiative
} from '@redes-board/shared';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangleIcon,
  ClientsIcon,
  CloseIcon,
  ExternalLinkIcon,
  PlusIcon,
  SearchIcon
} from '../components/Icons';
import { useAuth } from '../contexts/AuthContext';
import {
  createClient,
  getFriendlyErrorMessage,
  subscribeClients,
  subscribeInitiatives,
  updateClient
} from '../lib/firestoreData';
import { Link } from '../lib/router';

export function ClientsPage() {
  const { member } = useAuth();
  const [clients, setClients] = useState<Client[]>([]);
  const [initiatives, setInitiatives] = useState<Initiative[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  // Modal state
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [clientId, setClientId] = useState('');
  const [name, setName] = useState('');
  const [hubClientId, setHubClientId] = useState('');
  const [driveUrl, setDriveUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const unsubClients = subscribeClients(
      (data) => {
        setClients(data);
        setLoading(false);
      },
      (err) => {
        setError(getFriendlyErrorMessage(err, 'No se pudo cargar el directorio de clientes.'));
        setLoading(false);
      }
    );
    const unsubInit = subscribeInitiatives(setInitiatives, () => {});
    return () => {
      unsubClients();
      unsubInit();
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (dialogOpen && !dialog.open) {
      dialog.showModal();
    } else if (!dialogOpen && dialog.open) {
      dialog.close();
    }
  }, [dialogOpen]);

  const countsByClient = useMemo(() => {
    const map = new Map<string, { paid: number; organic: number; total: number }>();
    for (const init of initiatives) {
      if (init.status === 'closed') {
        continue;
      }
      const entry = map.get(init.clientId) ?? { paid: 0, organic: 0, total: 0 };
      entry.total += 1;
      if (init.vertical === 'paid_media') {
        entry.paid += 1;
      } else {
        entry.organic += 1;
      }
      map.set(init.clientId, entry);
    }
    return map;
  }, [initiatives]);

  const filteredClients = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) {
      return clients;
    }
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(term) ||
        c.clientId.toLowerCase().includes(term) ||
        (c.hubClientId ?? '').toLowerCase().includes(term)
    );
  }, [clients, search]);

  const openCreate = () => {
    setEditing(null);
    setClientId('');
    setName('');
    setHubClientId('');
    setDriveUrl('');
    setNotes('');
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (client: Client) => {
    setEditing(client);
    setClientId(client.clientId);
    setName(client.name);
    setHubClientId(client.hubClientId ?? '');
    setDriveUrl(client.driveUrl ?? '');
    setNotes(client.notes ?? '');
    setFormError(null);
    setDialogOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!member) {
      return;
    }
    setFormError(null);
    setSaving(true);
    try {
      const payload = {
        clientId: editing ? editing.clientId : normalizeSlug(clientId || name),
        name,
        hubClientId,
        driveUrl,
        notes
      };
      if (editing) {
        await updateClient(payload);
      } else {
        await createClient(payload, member.uid);
      }
      setDialogOpen(false);
    } catch (err) {
      setFormError(getFriendlyErrorMessage(err, 'No se pudo guardar el cliente.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <header className="page-header">
        <div>
          <h1>Clientes</h1>
          <p className="page-subtitle">
            Directorio de cuentas activas, enlaces a Drive / hub-reportes y cantidad de iniciativas
            por vertical.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          <PlusIcon size={16} />
          <span>Nuevo cliente</span>
        </button>
      </header>

      {error && (
        <div className="alert alert-danger" role="alert">
          <div className="alert-content">
            <AlertTriangleIcon size={16} />
            <span>{error}</span>
          </div>
        </div>
      )}

      <section className="panel">
        <div className="filter-bar">
          <div className="filter-search" style={{ maxWidth: '380px' }}>
            <SearchIcon size={15} />
            <input
              type="search"
              className="input"
              aria-label="Buscar cliente"
              placeholder="Buscar por nombre, slug o ID de Hub…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div className="skeleton skeleton-line" />
            <div className="skeleton skeleton-line" />
            <div className="skeleton skeleton-line" />
          </div>
        ) : filteredClients.length === 0 ? (
          <div className="empty-state">
            <span className="empty-state-icon">
              <ClientsIcon size={20} />
            </span>
            <h3>{clients.length === 0 ? 'Todavía no hay clientes' : 'Sin coincidencias'}</h3>
            <p>
              {clients.length === 0
                ? 'Agregá tu primer cliente para poder crear iniciativas desde la web o vía MCP.'
                : 'Probá con otro término de búsqueda.'}
            </p>
            {clients.length === 0 && (
              <button type="button" className="btn btn-primary" onClick={openCreate}>
                <PlusIcon size={15} />
                <span>Nuevo cliente</span>
              </button>
            )}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Iniciativas activas</th>
                  <th>Hub / Drive</th>
                  <th>Notas</th>
                  <th style={{ textAlign: 'right' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredClients.map((client) => {
                  const counts = countsByClient.get(client.clientId) ?? {
                    paid: 0,
                    organic: 0,
                    total: 0
                  };
                  return (
                    <tr key={client.clientId}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{client.name}</div>
                        <div className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                          {client.clientId}
                        </div>
                      </td>
                      <td>
                        <div className="cluster-xs">
                          <span className="badge badge-paid tabular">{counts.paid} Paid</span>
                          <span className="badge badge-organic tabular">
                            {counts.organic} Orgánico
                          </span>
                        </div>
                      </td>
                      <td>
                        <div className="stack-xs">
                          {client.hubClientId && (
                            <span className="mono" style={{ fontSize: 'var(--text-xs)' }}>
                              Hub: {client.hubClientId}
                            </span>
                          )}
                          {client.driveUrl && (
                            <a
                              href={client.driveUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="quick-link"
                            >
                              <span>Drive</span>
                              <ExternalLinkIcon size={11} />
                            </a>
                          )}
                          {!client.hubClientId && !client.driveUrl && (
                            <span style={{ color: 'var(--color-text-muted)', fontSize: 'var(--text-xs)' }}>
                              —
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ maxWidth: '280px', color: 'var(--color-text-secondary)' }}>
                        {client.notes || '—'}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div className="cluster-xs" style={{ justifyContent: 'flex-end' }}>
                          <Link
                            to={`/?clientId=${encodeURIComponent(client.clientId)}`}
                            className="btn btn-secondary btn-sm"
                          >
                            Ver tablero
                          </Link>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => openEdit(client)}
                          >
                            Editar
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <dialog
        ref={dialogRef}
        className="rb-dialog"
        aria-labelledby="client-dialog-title"
        onCancel={(e) => {
          e.preventDefault();
          if (!saving) {
            setDialogOpen(false);
          }
        }}
      >
        <form onSubmit={(e) => void handleSubmit(e)}>
          <div className="dialog-header">
            <h2 id="client-dialog-title">{editing ? 'Editar cliente' : 'Nuevo cliente'}</h2>
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              aria-label="Cerrar"
              onClick={() => setDialogOpen(false)}
            >
              <CloseIcon />
            </button>
          </div>
          <div className="dialog-body">
            {formError && (
              <div className="alert alert-danger" role="alert">
                <span>{formError}</span>
              </div>
            )}
            <div className="form-grid">
              <div className="field span-2">
                <label htmlFor="cl-name">Nombre visible</label>
                <input
                  id="cl-name"
                  className="input"
                  type="text"
                  maxLength={80}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (!editing && !clientId) {
                      setClientId(normalizeSlug(e.target.value, 60));
                    }
                  }}
                  required
                />
              </div>
              <div className="field span-2">
                <label htmlFor="cl-slug">Slug identificador</label>
                <input
                  id="cl-slug"
                  className="input mono"
                  type="text"
                  maxLength={80}
                  disabled={Boolean(editing)}
                  value={clientId}
                  onChange={(e) => setClientId(normalizeSlug(e.target.value, 80))}
                  placeholder="marca-norte"
                  required
                />
                {!editing && (
                  <span className="field-hint">
                    Solo minúsculas, números y guiones. No se puede modificar después.
                  </span>
                )}
              </div>
              <div className="field">
                <label htmlFor="cl-hub">ID en hub-reportes (opcional)</label>
                <input
                  id="cl-hub"
                  className="input mono"
                  type="text"
                  maxLength={120}
                  value={hubClientId}
                  onChange={(e) => setHubClientId(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="cl-drive">URL carpeta Drive (opcional)</label>
                <input
                  id="cl-drive"
                  className="input"
                  type="url"
                  placeholder="https://drive.google.com/..."
                  value={driveUrl}
                  onChange={(e) => setDriveUrl(e.target.value)}
                />
              </div>
              <div className="field span-2">
                <label htmlFor="cl-notes">Notas breves (sin PII ni secretos)</label>
                <textarea
                  id="cl-notes"
                  className="textarea"
                  maxLength={1000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>
          </div>
          <div className="dialog-footer">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={saving}
              onClick={() => setDialogOpen(false)}
            >
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Guardando…' : editing ? 'Guardar cambios' : 'Crear cliente'}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
