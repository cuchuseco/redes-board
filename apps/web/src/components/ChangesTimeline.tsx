import {
  CHANGE_CATEGORIES,
  CHANGE_SOURCES,
  type ChangeCategory,
  type ChangeSource,
  type Member
} from '@redes-board/shared';
import { useMemo, useState, type FormEvent } from 'react';
import {
  getFriendlyErrorMessage,
  logManualChange,
  type ChangeRecord
} from '../lib/firestoreData';
import {
  CHANGE_CATEGORY_LABELS,
  CHANGE_SOURCE_LABELS,
  formatDateTime
} from '../lib/format';
import { ChangeSourceBadge } from './Badges';
import { ChevronDownIcon, PlusIcon } from './Icons';

interface ChangesTimelineProps {
  initiativeId: string;
  changes: ChangeRecord[];
  currentMember: Member;
}

export function ChangesTimeline({
  initiativeId,
  changes,
  currentMember
}: ChangesTimelineProps) {
  const [categoryFilter, setCategoryFilter] = useState<ChangeCategory | 'all'>('all');
  const [sourceFilter, setSourceFilter] = useState<ChangeSource | 'all'>('all');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [showForm, setShowForm] = useState(false);

  // Manual change form
  const [category, setCategory] = useState<ChangeCategory>('status');
  const [summary, setSummary] = useState('');
  const [details, setDetails] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return changes.filter((c) => {
      if (categoryFilter !== 'all' && c.category !== categoryFilter) {
        return false;
      }
      if (sourceFilter !== 'all' && c.source !== sourceFilter) {
        return false;
      }
      return true;
    });
  }, [changes, categoryFilter, sourceFilter]);

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!summary.trim()) {
      setError('El resumen del cambio es obligatorio.');
      return;
    }
    setSaving(true);
    try {
      await logManualChange(initiativeId, currentMember, {
        category,
        summary,
        details
      });
      setSummary('');
      setDetails('');
      setShowForm(false);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, 'No se pudo registrar el cambio.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="panel" aria-labelledby="changes-heading">
      <div className="panel-header">
        <div className="cluster-xs">
          <h2 id="changes-heading">Bitácora de cambios</h2>
          <span className="badge badge-neutral tabular">{changes.length}</span>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setShowForm((prev) => !prev)}
        >
          <PlusIcon size={14} />
          <span>Registrar cambio manual</span>
        </button>
      </div>

      {error && (
        <div style={{ padding: '0.75rem 1.25rem 0' }}>
          <div className="alert alert-danger" role="alert" style={{ marginBottom: 0 }}>
            <span>{error}</span>
          </div>
        </div>
      )}

      {showForm && (
        <form
          className="inline-form"
          style={{ borderTop: 0, borderBottom: '1px solid var(--color-border)', borderRadius: 0 }}
          onSubmit={(e) => void handleSubmit(e)}
        >
          <div className="form-grid">
            <div className="field">
              <label htmlFor="ch-category">Categoría</label>
              <select
                id="ch-category"
                className="select"
                value={category}
                onChange={(e) => setCategory(e.target.value as ChangeCategory)}
              >
                {CHANGE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {CHANGE_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>
            <div className="field span-2">
              <label htmlFor="ch-summary">Resumen (se muestra en el tablero)</label>
              <input
                id="ch-summary"
                className="input"
                type="text"
                maxLength={240}
                placeholder="Ej. Se aprobó la grilla semanal con el cliente."
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                required
              />
            </div>
            <div className="field span-2">
              <label htmlFor="ch-details">Detalle (opcional, sin PII)</label>
              <textarea
                id="ch-details"
                className="textarea"
                maxLength={4000}
                placeholder="Notas adicionales para el equipo."
                value={details}
                onChange={(e) => setDetails(e.target.value)}
              />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowForm(false)}
              disabled={saving}
            >
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
              {saving ? 'Registrando…' : 'Registrar cambio'}
            </button>
          </div>
        </form>
      )}

      <div
        className="filter-row"
        style={{
          padding: '0.625rem 1.25rem',
          borderBottom: '1px solid var(--color-border)',
          background: 'var(--color-surface-subtle)'
        }}
      >
        <select
          aria-label="Filtrar cambios por categoría"
          className="select select-sm"
          style={{ width: 'auto' }}
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as ChangeCategory | 'all')}
        >
          <option value="all">Todas las categorías</option>
          {CHANGE_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {CHANGE_CATEGORY_LABELS[cat]}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar cambios por origen"
          className="select select-sm"
          style={{ width: 'auto' }}
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value as ChangeSource | 'all')}
        >
          <option value="all">Todos los orígenes</option>
          {CHANGE_SOURCES.map((src) => (
            <option key={src} value={src}>
              {CHANGE_SOURCE_LABELS[src]}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state" style={{ padding: '1.75rem 1.25rem' }}>
          <p>
            {changes.length === 0
              ? 'Todavía no hay cambios registrados en esta iniciativa.'
              : 'No hay cambios que coincidan con los filtros seleccionados.'}
          </p>
        </div>
      ) : (
        <div className="timeline-list">
          {filtered.map((item) => {
            const isExpanded = expandedIds.has(item.changeId);
            return (
              <article key={item.changeId} className="timeline-item">
                <div className="timeline-head">
                  <span className="timeline-actor">{item.actorName}</span>
                  {item.platformActorName && (
                    <span>(en plataforma: {item.platformActorName})</span>
                  )}
                  <ChangeSourceBadge source={item.source} ide={item.ide} />
                  <span className="badge badge-neutral">
                    {CHANGE_CATEGORY_LABELS[item.category]}
                  </span>
                  <time className="tabular" style={{ marginLeft: 'auto' }}>
                    {formatDateTime(item.occurredAt)}
                  </time>
                </div>

                <div className="timeline-summary">{item.summary}</div>

                {item.details && (
                  <div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ paddingLeft: 0 }}
                      aria-expanded={isExpanded}
                      onClick={() => toggleExpanded(item.changeId)}
                    >
                      <ChevronDownIcon
                        size={13}
                        style={{
                          transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
                          transition: 'transform 150ms ease'
                        }}
                      />
                      <span>{isExpanded ? 'Ocultar detalle' : 'Ver detalle'}</span>
                    </button>
                    {isExpanded && <div className="timeline-details">{item.details}</div>}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
