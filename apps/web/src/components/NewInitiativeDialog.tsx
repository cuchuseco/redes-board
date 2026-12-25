import {
  normalizeSlug,
  type Client,
  type Member,
  type Vertical
} from '@redes-board/shared';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createInitiative, getFriendlyErrorMessage } from '../lib/firestoreData';
import { CloseIcon } from './Icons';

interface NewInitiativeDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated: (initiativeId: string) => void;
  clients: Client[];
  members: Member[];
  defaultOwnerId: string;
}

export function NewInitiativeDialog({
  open,
  onClose,
  onCreated,
  clients,
  members,
  defaultOwnerId
}: NewInitiativeDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [clientId, setClientId] = useState('');
  const [vertical, setVertical] = useState<Vertical>('paid_media');
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [ownerId, setOwnerId] = useState(defaultOwnerId);
  const [summary, setSummary] = useState('');
  const [budget, setBudget] = useState('');
  const [currency, setCurrency] = useState('ARS');
  const [platforms, setPlatforms] = useState('meta_ads');
  const [channels, setChannels] = useState('instagram');
  const [period, setPeriod] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [gridSheetUrl, setGridSheetUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open) {
      if (!clientId && clients.length > 0) {
        setClientId(clients[0]!.clientId);
      }
      if (!ownerId) {
        setOwnerId(defaultOwnerId);
      }
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, clients, clientId, ownerId, defaultOwnerId]);

  const handleTitleChange = (value: string) => {
    setTitle(value);
    if (!slugTouched) {
      setSlug(normalizeSlug(value, 60));
    }
  };

  const resetForm = () => {
    setTitle('');
    setSlug('');
    setSlugTouched(false);
    setSummary('');
    setBudget('');
    setPlatforms('meta_ads');
    setChannels('instagram');
    setGridSheetUrl('');
    setError(null);
  };

  const handleClose = () => {
    if (saving) {
      return;
    }
    resetForm();
    onClose();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!clientId) {
      setError('Seleccioná un cliente o crealo primero en la sección Clientes.');
      return;
    }
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('El título es obligatorio.');
      return;
    }
    const cleanSlug = normalizeSlug(slug || trimmedTitle, 80);
    if (!cleanSlug) {
      setError('El identificador (slug) no es válido.');
      return;
    }
    const trimmedGrid = gridSheetUrl.trim();
    if (trimmedGrid && !trimmedGrid.startsWith('https://')) {
      setError('La URL de la grilla debe comenzar con https://');
      return;
    }

    setSaving(true);
    try {
      const parsedBudget =
        budget.trim().length > 0 && !Number.isNaN(Number(budget)) ? Number(budget) : null;

      const id = await createInitiative({
        clientId,
        slug: cleanSlug,
        vertical,
        title: trimmedTitle,
        ownerId: ownerId || defaultOwnerId,
        currentStateSummary: summary,
        paid:
          vertical === 'paid_media'
            ? {
                platforms: platforms
                  .split(',')
                  .map((p) => p.trim())
                  .filter(Boolean),
                budget: parsedBudget,
                currency: currency.trim() || 'ARS'
              }
            : undefined,
        organic:
          vertical === 'social_organic'
            ? {
                channels: channels
                  .split(',')
                  .map((c) => c.trim())
                  .filter(Boolean),
                period: period.trim() || 'always-on',
                gridSheetUrl: trimmedGrid || null
              }
            : undefined
      });
      resetForm();
      onCreated(id);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, 'No se pudo crear la iniciativa.'));
    } finally {
      setSaving(false);
    }
  };

  const activeMembers = members.filter((m) => m.active);

  return (
    <dialog
      ref={dialogRef}
      className="rb-dialog"
      aria-labelledby="new-initiative-title"
      onCancel={(e) => {
        e.preventDefault();
        handleClose();
      }}
    >
      <form onSubmit={(e) => void handleSubmit(e)}>
        <div className="dialog-header">
          <h2 id="new-initiative-title">Nueva iniciativa</h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label="Cerrar"
            onClick={handleClose}
          >
            <CloseIcon />
          </button>
        </div>

        <div className="dialog-body">
          {error && (
            <div className="alert alert-danger" role="alert">
              <span>{error}</span>
            </div>
          )}

          {clients.length === 0 && (
            <div className="alert alert-warning">
              <span>
                Todavía no hay clientes cargados. Creá primero uno en <strong>Clientes</strong>.
              </span>
            </div>
          )}

          <div className="form-grid">
            <div className="field">
              <label htmlFor="ni-client">Cliente</label>
              <select
                id="ni-client"
                className="select"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                required
              >
                <option value="" disabled>
                  Seleccionar cliente…
                </option>
                {clients.map((c) => (
                  <option key={c.clientId} value={c.clientId}>
                    {c.name} ({c.clientId})
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="ni-vertical">Vertical</label>
              <select
                id="ni-vertical"
                className="select"
                value={vertical}
                onChange={(e) => setVertical(e.target.value as Vertical)}
              >
                <option value="paid_media">Paid Media</option>
                <option value="social_organic">Redes Orgánicas</option>
              </select>
            </div>

            <div className="field span-2">
              <label htmlFor="ni-title">Título</label>
              <input
                id="ni-title"
                className="input"
                type="text"
                maxLength={120}
                placeholder={
                  vertical === 'paid_media'
                    ? 'Ej. Lanzamiento Curso Verano'
                    : 'Ej. Redes Orgánicas Enero 2027'
                }
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="ni-slug">Slug identificador</label>
              <input
                id="ni-slug"
                className="input mono"
                type="text"
                maxLength={80}
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(normalizeSlug(e.target.value, 80));
                }}
                placeholder="2027-01-lanzamiento"
                required
              />
              <span className="field-hint">Solo minúsculas, números y guiones.</span>
            </div>

            <div className="field">
              <label htmlFor="ni-owner">Responsable</label>
              <select
                id="ni-owner"
                className="select"
                value={ownerId}
                onChange={(e) => setOwnerId(e.target.value)}
              >
                {activeMembers.map((m) => (
                  <option key={m.uid} value={m.uid}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            {vertical === 'paid_media' ? (
              <>
                <div className="field">
                  <label htmlFor="ni-platforms">Plataformas</label>
                  <input
                    id="ni-platforms"
                    className="input"
                    type="text"
                    value={platforms}
                    onChange={(e) => setPlatforms(e.target.value)}
                    placeholder="meta_ads, google_ads"
                  />
                  <span className="field-hint">Separadas por coma.</span>
                </div>
                <div className="field">
                  <label htmlFor="ni-budget">Presupuesto</label>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <input
                      id="ni-budget"
                      className="input tabular"
                      type="number"
                      min="0"
                      step="any"
                      value={budget}
                      onChange={(e) => setBudget(e.target.value)}
                      placeholder="200000"
                    />
                    <select
                      aria-label="Moneda"
                      className="select"
                      style={{ width: '92px' }}
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                    >
                      <option value="ARS">ARS</option>
                      <option value="USD">USD</option>
                      <option value="EUR">EUR</option>
                    </select>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="field">
                  <label htmlFor="ni-channels">Canales</label>
                  <input
                    id="ni-channels"
                    className="input"
                    type="text"
                    value={channels}
                    onChange={(e) => setChannels(e.target.value)}
                    placeholder="instagram, tiktok, linkedin"
                  />
                  <span className="field-hint">Separados por coma.</span>
                </div>
                <div className="field">
                  <label htmlFor="ni-period">Período (YYYY-MM)</label>
                  <input
                    id="ni-period"
                    className="input mono"
                    type="text"
                    value={period}
                    onChange={(e) => setPeriod(e.target.value)}
                    placeholder="2027-01"
                  />
                </div>
                <div className="field span-2">
                  <label htmlFor="ni-grid">URL de grilla Google Sheets (opcional)</label>
                  <input
                    id="ni-grid"
                    className="input"
                    type="url"
                    value={gridSheetUrl}
                    onChange={(e) => setGridSheetUrl(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                  />
                </div>
              </>
            )}

            <div className="field span-2">
              <label htmlFor="ni-summary">Resumen inicial (sin PII)</label>
              <textarea
                id="ni-summary"
                className="textarea"
                maxLength={2000}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Contexto breve del estado actual, objetivos o pendientes."
              />
            </div>
          </div>
        </div>

        <div className="dialog-footer">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleClose}
            disabled={saving}
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={saving || clients.length === 0}
          >
            {saving ? 'Creando…' : 'Crear iniciativa'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
