import {
  INITIATIVE_HEALTHS,
  INITIATIVE_STATUSES,
  isInitiativeStale,
  LINK_KINDS,
  type Client,
  type Initiative,
  type InitiativeHealth,
  type InitiativeStatus,
  type LinkItem,
  type LinkKind,
  type Member
} from '@redes-board/shared';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { HealthBadge, StaleBadge, StatusBadge, VerticalBadge } from '../components/Badges';
import { ChangesTimeline } from '../components/ChangesTimeline';
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  ExternalLinkIcon,
  PlusIcon
} from '../components/Icons';
import { NextStepsPanel } from '../components/NextStepsPanel';
import { useAuth } from '../contexts/AuthContext';
import {
  getFriendlyErrorMessage,
  subscribeClients,
  subscribeInitiativeChanges,
  subscribeInitiativeDoc,
  subscribeInitiativeSteps,
  subscribeMembers,
  updateInitiativeFields,
  type ChangeRecord,
  type NextStepRecord
} from '../lib/firestoreData';
import {
  daysSince,
  formatCurrency,
  formatDateTime,
  formatIsoDate,
  formatRelativeTime,
  HEALTH_LABELS,
  LINK_KIND_LABELS,
  STATUS_LABELS
} from '../lib/format';
import { Link } from '../lib/router';

export function InitiativeDetailPage({ initiativeId }: { initiativeId: string }) {
  const { member } = useAuth();
  const [initiative, setInitiative] = useState<Initiative | null>(null);
  const [changes, setChanges] = useState<ChangeRecord[]>([]);
  const [steps, setSteps] = useState<NextStepRecord[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingMeta, setSavingMeta] = useState(false);

  // Editable summary with explicit confirmation
  const [editingSummary, setEditingSummary] = useState(false);
  const [summaryDraft, setSummaryDraft] = useState('');

  // Quick link form
  const [showLinkForm, setShowLinkForm] = useState(false);
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkKind, setLinkKind] = useState<LinkKind>('other');

  useEffect(() => {
    setLoading(true);
    setError(null);

    const onErr = (err: Error) => {
      setError(getFriendlyErrorMessage(err, 'No se pudo cargar la iniciativa.'));
      setLoading(false);
    };

    const unsubInit = subscribeInitiativeDoc(
      initiativeId,
      (data) => {
        setInitiative(data);
        setLoading(false);
      },
      onErr
    );
    const unsubChanges = subscribeInitiativeChanges(initiativeId, setChanges, () => {});
    const unsubSteps = subscribeInitiativeSteps(initiativeId, setSteps, () => {});
    const unsubClients = subscribeClients(setClients, () => {});
    const unsubMembers = subscribeMembers(setMembers, () => {});

    return () => {
      unsubInit();
      unsubChanges();
      unsubSteps();
      unsubClients();
      unsubMembers();
    };
  }, [initiativeId]);

  const clientName = useMemo(() => {
    if (!initiative) {
      return '';
    }
    return clients.find((c) => c.clientId === initiative.clientId)?.name ?? initiative.clientId;
  }, [clients, initiative]);

  if (!member) {
    return null;
  }

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        <div className="skeleton skeleton-sm" style={{ width: '120px' }} />
        <div className="skeleton skeleton-title" />
        <div className="panel panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-sm" />
        </div>
      </div>
    );
  }

  if (!initiative) {
    return (
      <div>
        <Link to="/" className="breadcrumb">
          <ArrowLeftIcon size={15} />
          <span>Volver al tablero</span>
        </Link>
        <div className="panel">
          <div className="empty-state">
            <span className="empty-state-icon">
              <AlertTriangleIcon size={20} />
            </span>
            <h1>Iniciativa no encontrada</h1>
            <p>
              No encontramos <code className="mono">{initiativeId}</code>. Puede haber sido
              eliminada o el enlace es incorrecto.
            </p>
            <Link to="/" className="btn btn-primary">
              Ir al tablero
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const now = new Date();
  const stale = isInitiativeStale(initiative, now);
  const staleDaysCount = daysSince(initiative.lastChangeAt ?? initiative.createdAt, now);

  const applyPatch = async (patch: Parameters<typeof updateInitiativeFields>[1]) => {
    setError(null);
    setSavingMeta(true);
    try {
      await updateInitiativeFields(initiative.initiativeId, patch);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, 'No se pudo actualizar la iniciativa.'));
    } finally {
      setSavingMeta(false);
    }
  };

  const toggleCollaborator = (uid: string) => {
    const current = initiative.collaboratorIds;
    const next = current.includes(uid)
      ? current.filter((id) => id !== uid)
      : [...current, uid];
    void applyPatch({ collaboratorIds: next });
  };

  const handleSaveSummary = async () => {
    await applyPatch({ currentStateSummary: summaryDraft });
    setEditingSummary(false);
  };

  const handleAddLink = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedUrl = linkUrl.trim();
    const trimmedLabel = linkLabel.trim();
    if (!trimmedUrl.startsWith('https://')) {
      setError('El enlace debe comenzar con https://');
      return;
    }
    if (!trimmedLabel) {
      setError('Ingresá una etiqueta para el enlace.');
      return;
    }
    const nextLinks: LinkItem[] = [
      ...initiative.links.filter((l) => l.url !== trimmedUrl),
      { label: trimmedLabel.slice(0, 80), url: trimmedUrl, kind: linkKind }
    ];
    await applyPatch({ links: nextLinks });
    setLinkLabel('');
    setLinkUrl('');
    setLinkKind('other');
    setShowLinkForm(false);
  };

  const handleRemoveLink = (url: string) => {
    const nextLinks = initiative.links.filter((l) => l.url !== url);
    void applyPatch({ links: nextLinks });
  };

  const otherActiveMembers = members.filter((m) => m.active && m.uid !== initiative.ownerId);

  return (
    <div>
      <Link to="/" className="breadcrumb">
        <ArrowLeftIcon size={15} />
        <span>Volver al tablero</span>
      </Link>

      <header className="detail-header">
        <div>
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-secondary)', marginBottom: 4 }}>
            <Link to={`/?clientId=${encodeURIComponent(initiative.clientId)}`}>
              {clientName}
            </Link>{' '}
            · <span className="mono">{initiative.slug}</span>
          </div>
          <h1>{initiative.title}</h1>
          <div className="cluster-xs" style={{ marginTop: '0.5rem' }}>
            <VerticalBadge vertical={initiative.vertical} />
            <StatusBadge status={initiative.status} />
            <HealthBadge health={initiative.health} />
            {stale && <StaleBadge days={staleDaysCount} />}
          </div>
        </div>
      </header>

      {error && (
        <div className="alert alert-danger" role="alert">
          <div className="alert-content">
            <AlertTriangleIcon size={16} />
            <span>{error}</span>
          </div>
        </div>
      )}

      <section className="detail-controls" aria-label="Controles rápidos de la iniciativa">
        <div className="detail-control-item">
          <label htmlFor="det-status">Estado</label>
          <select
            id="det-status"
            className="select select-sm"
            value={initiative.status}
            disabled={savingMeta}
            onChange={(e) => void applyPatch({ status: e.target.value as InitiativeStatus })}
          >
            {INITIATIVE_STATUSES.map((st) => (
              <option key={st} value={st}>
                {STATUS_LABELS[st]}
              </option>
            ))}
          </select>
        </div>

        <div className="detail-control-item">
          <label htmlFor="det-health">Salud</label>
          <select
            id="det-health"
            className="select select-sm"
            value={initiative.health}
            disabled={savingMeta}
            onChange={(e) => void applyPatch({ health: e.target.value as InitiativeHealth })}
          >
            {INITIATIVE_HEALTHS.map((h) => (
              <option key={h} value={h}>
                {HEALTH_LABELS[h]}
              </option>
            ))}
          </select>
        </div>

        <div className="detail-control-item">
          <label htmlFor="det-owner">Responsable</label>
          <select
            id="det-owner"
            className="select select-sm"
            value={initiative.ownerId}
            disabled={savingMeta}
            onChange={(e) => void applyPatch({ ownerId: e.target.value })}
          >
            {members.map((m) => (
              <option key={m.uid} value={m.uid}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        <div className="detail-control-item" style={{ flex: '1 1 240px' }}>
          <label>Colaboradores</label>
          <div className="collab-picker">
            {otherActiveMembers.length === 0 ? (
              <span className="field-hint">Sin otros miembros activos.</span>
            ) : (
              otherActiveMembers.map((m) => {
                const selected = initiative.collaboratorIds.includes(m.uid);
                return (
                  <button
                    key={m.uid}
                    type="button"
                    className="collab-toggle"
                    aria-pressed={selected}
                    disabled={savingMeta}
                    onClick={() => toggleCollaborator(m.uid)}
                  >
                    {m.name}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </section>

      <div className="detail-grid">
        <div className="detail-col">
          <section className="panel" aria-labelledby="summary-heading">
            <div className="panel-header">
              <div>
                <h2 id="summary-heading">Resumen actual</h2>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', marginTop: 2 }}>
                  Última edición: {formatDateTime(initiative.updatedAt)} · Último cambio:{' '}
                  {initiative.lastChangeAt
                    ? `${formatRelativeTime(initiative.lastChangeAt, now)} por ${initiative.lastChangeByName ?? 'Equipo'}`
                    : 'Sin cambios'}
                </div>
              </div>
              {!editingSummary && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setSummaryDraft(initiative.currentStateSummary);
                    setEditingSummary(true);
                  }}
                >
                  Editar resumen
                </button>
              )}
            </div>
            <div className="panel-body">
              {editingSummary ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <textarea
                    className="textarea"
                    rows={5}
                    maxLength={2000}
                    aria-label="Resumen operativo actual"
                    value={summaryDraft}
                    onChange={(e) => setSummaryDraft(e.target.value)}
                  />
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={savingMeta}
                      onClick={() => setEditingSummary(false)}
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={savingMeta}
                      onClick={() => void handleSaveSummary()}
                    >
                      {savingMeta ? 'Guardando…' : 'Confirmar y guardar'}
                    </button>
                  </div>
                </div>
              ) : initiative.currentStateSummary ? (
                <p className="summary-prose">{initiative.currentStateSummary}</p>
              ) : (
                <p style={{ color: 'var(--color-text-muted)' }}>
                  Sin resumen cargado todavía. Podés editarlo acá o desde tu IDE.
                </p>
              )}
            </div>
          </section>

          <NextStepsPanel
            initiativeId={initiative.initiativeId}
            steps={steps}
            members={members}
            currentMember={member}
          />

          <ChangesTimeline
            initiativeId={initiative.initiativeId}
            changes={changes}
            currentMember={member}
          />
        </div>

        <div className="detail-col">
          {initiative.vertical === 'paid_media' && initiative.paid && (
            <section className="panel" aria-labelledby="paid-meta-heading">
              <div className="panel-header">
                <h2 id="paid-meta-heading">Datos de Paid Media</h2>
              </div>
              <div className="panel-body">
                <dl className="meta-dl">
                  <div>
                    <dt>Plataformas</dt>
                    <dd>
                      {initiative.paid.platforms.length > 0
                        ? initiative.paid.platforms.join(', ')
                        : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt>Presupuesto</dt>
                    <dd className="tabular">
                      {formatCurrency(initiative.paid.budget, initiative.paid.currency)}
                    </dd>
                  </div>
                  <div>
                    <dt>Vigencia</dt>
                    <dd className="tabular">
                      {initiative.paid.startDate || initiative.paid.endDate
                        ? `${formatIsoDate(initiative.paid.startDate)} → ${initiative.paid.endDate ? formatIsoDate(initiative.paid.endDate) : 'Always-on'}`
                        : 'Sin definir'}
                    </dd>
                  </div>
                  <div>
                    <dt>Objetivo / KPI</dt>
                    <dd>
                      {[initiative.paid.objective, initiative.paid.kpiTarget]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt>Cuentas publicitarias</dt>
                    <dd className="mono" style={{ fontSize: 'var(--text-xs)' }}>
                      {initiative.paid.adAccountIds.length > 0
                        ? initiative.paid.adAccountIds.join(', ')
                        : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt>IDs de campaña</dt>
                    <dd className="mono" style={{ fontSize: 'var(--text-xs)' }}>
                      {initiative.paid.externalCampaignIds.length > 0
                        ? initiative.paid.externalCampaignIds.join(', ')
                        : '—'}
                    </dd>
                  </div>
                </dl>

                {initiative.paid.auditSummary && (
                  <div className="audit-strip">
                    <strong style={{ width: '100%' }}>
                      Última auditoría (revisar-config)
                      {initiative.paid.auditSummary.lastAuditedAt &&
                        ` · ${formatDateTime(initiative.paid.auditSummary.lastAuditedAt)}`}
                    </strong>
                    <span className="badge badge-blocked tabular">
                      {initiative.paid.auditSummary.blockers} bloqueantes
                    </span>
                    <span className="badge badge-attention tabular">
                      {initiative.paid.auditSummary.highs} altas
                    </span>
                    <span className="badge badge-neutral tabular">
                      {initiative.paid.auditSummary.mediums} medias
                    </span>
                  </div>
                )}
              </div>
            </section>
          )}

          {initiative.vertical === 'social_organic' && initiative.organic && (
            <section className="panel" aria-labelledby="organic-meta-heading">
              <div className="panel-header">
                <h2 id="organic-meta-heading">Datos de Redes Orgánicas</h2>
              </div>
              <div className="panel-body">
                {initiative.organic.gridSheetUrl && (
                  <a
                    href={initiative.organic.gridSheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="sheet-cta"
                  >
                    <span>Abrir grilla en Google Sheets</span>
                    <ExternalLinkIcon size={15} />
                  </a>
                )}

                <dl className="meta-dl">
                  <div>
                    <dt>Período</dt>
                    <dd className="mono">{initiative.organic.period}</dd>
                  </div>
                  <div>
                    <dt>Canales</dt>
                    <dd>
                      {initiative.organic.channels.length > 0
                        ? initiative.organic.channels.join(', ')
                        : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt>Cadencia</dt>
                    <dd>{initiative.organic.cadence || '—'}</dd>
                  </div>
                  <div>
                    <dt>Aprobaciones pendientes</dt>
                    <dd className="tabular">
                      {initiative.organic.pendingApprovalsCount ?? '—'}
                    </dd>
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <dt>Pilares de contenido</dt>
                    <dd>
                      {initiative.organic.contentPillars.length > 0 ? (
                        <div className="cluster-xs" style={{ marginTop: 4 }}>
                          {initiative.organic.contentPillars.map((pillar) => (
                            <span key={pillar} className="badge badge-neutral">
                              {pillar}
                            </span>
                          ))}
                        </div>
                      ) : (
                        '—'
                      )}
                    </dd>
                  </div>
                </dl>
              </div>
            </section>
          )}

          <section className="panel" aria-labelledby="links-heading">
            <div className="panel-header">
              <h2 id="links-heading">Enlaces rápidos</h2>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowLinkForm((prev) => !prev)}
              >
                <PlusIcon size={13} />
                <span>Agregar</span>
              </button>
            </div>

            {showLinkForm && (
              <form
                className="inline-form"
                style={{ borderTop: 0, borderBottom: '1px solid var(--color-border)', borderRadius: 0 }}
                onSubmit={(e) => void handleAddLink(e)}
              >
                <div className="field">
                  <label htmlFor="lk-label">Etiqueta</label>
                  <input
                    id="lk-label"
                    className="input input-sm"
                    type="text"
                    maxLength={80}
                    placeholder="Ej. Reporte mensual Hub"
                    value={linkLabel}
                    onChange={(e) => setLinkLabel(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="lk-url">URL (https://)</label>
                  <input
                    id="lk-url"
                    className="input input-sm"
                    type="url"
                    placeholder="https://..."
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="lk-kind">Tipo</label>
                  <select
                    id="lk-kind"
                    className="select select-sm"
                    value={linkKind}
                    onChange={(e) => setLinkKind(e.target.value as LinkKind)}
                  >
                    {LINK_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {LINK_KIND_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setShowLinkForm(false)}
                  >
                    Cancelar
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={savingMeta}>
                    Guardar enlace
                  </button>
                </div>
              </form>
            )}

            <div className="panel-body">
              {initiative.links.length === 0 ? (
                <p style={{ color: 'var(--color-text-muted)', fontSize: 'var(--text-sm)' }}>
                  No hay enlaces cargados todavía.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {initiative.links.map((link) => (
                    <div
                      key={link.url}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.5rem',
                        padding: '0.5rem 0.625rem',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--color-border)',
                        background: 'var(--color-surface-subtle)'
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <a
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            fontWeight: 500,
                            fontSize: 'var(--text-sm)'
                          }}
                        >
                          <span>{link.label}</span>
                          <ExternalLinkIcon size={12} />
                        </a>
                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                          {LINK_KIND_LABELS[link.kind]}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        aria-label={`Quitar enlace ${link.label}`}
                        disabled={savingMeta}
                        onClick={() => handleRemoveLink(link.url)}
                      >
                        Quitar
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
