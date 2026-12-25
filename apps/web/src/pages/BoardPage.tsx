import {
  DEFAULT_STALE_DAYS,
  INITIATIVE_HEALTHS,
  INITIATIVE_STATUSES,
  isInitiativeStale,
  type Client,
  type Initiative,
  type InitiativeHealth,
  type InitiativeStatus,
  type Member,
  type Vertical
} from '@redes-board/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { HealthBadge, StaleBadge, StatusBadge, VerticalBadge } from '../components/Badges';
import {
  AlertTriangleIcon,
  BoardIcon,
  ClockIcon,
  ExternalLinkIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
  SparklesIcon,
  XOctagonIcon
} from '../components/Icons';
import { NewInitiativeDialog } from '../components/NewInitiativeDialog';
import { useAuth } from '../contexts/AuthContext';
import {
  computeBoardSummary,
  filterInitiatives,
  getDefaultBoardScope,
  hasActiveFilters,
  INITIAL_BOARD_FILTERS,
  type BoardFilters
} from '../lib/boardFilters';
import {
  getFriendlyErrorMessage,
  subscribeClients,
  subscribeInitiatives,
  subscribeMembers
} from '../lib/firestoreData';
import {
  daysSince,
  formatRelativeTime,
  HEALTH_LABELS,
  STATUS_LABELS
} from '../lib/format';
import { Link, useLocation, useNavigate } from '../lib/router';

export function BoardPage() {
  const { member } = useAuth();
  const { params } = useLocation();
  const navigate = useNavigate();

  const [initiatives, setInitiatives] = useState<Initiative[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [dialogOpen, setDialogOpen] = useState(false);

  const initialClientParam = params.get('clientId') ?? '';
  const [filters, setFilters] = useState<BoardFilters>(() => ({
    ...INITIAL_BOARD_FILTERS,
    clientId: initialClientParam
  }));
  const [clientQuery, setClientQuery] = useState('');
  const scopeInitializedRef = useRef(Boolean(initialClientParam));

  useEffect(() => {
    setLoading(true);
    setError(null);
    let initLoaded = false;

    const handleError = (err: Error) => {
      setError(getFriendlyErrorMessage(err, 'No se pudo cargar el tablero.'));
      setLoading(false);
    };

    const unsubInit = subscribeInitiatives((data) => {
      setInitiatives(data);
      initLoaded = true;
      setLoading(false);
      if (!scopeInitializedRef.current && member) {
        scopeInitializedRef.current = true;
        setFilters((prev) => ({
          ...prev,
          scope: getDefaultBoardScope(data, member.uid)
        }));
      }
    }, handleError);

    const unsubClients = subscribeClients(setClients, () => {
      if (!initLoaded) {
        setLoading(false);
      }
    });
    const unsubMembers = subscribeMembers(setMembers, () => {});

    return () => {
      unsubInit();
      unsubClients();
      unsubMembers();
    };
  }, [member, retryTick]);

  useEffect(() => {
    const paramClient = params.get('clientId') ?? '';
    if (paramClient) {
      setFilters((prev) => ({
        ...prev,
        scope: 'team',
        clientId: paramClient
      }));
    }
  }, [params]);

  const clientsById = useMemo(() => {
    const map = new Map<string, Client>();
    for (const c of clients) {
      map.set(c.clientId, c);
    }
    return map;
  }, [clients]);

  const membersById = useMemo(() => {
    const map = new Map<string, Member>();
    for (const m of members) {
      map.set(m.uid, m);
    }
    return map;
  }, [members]);

  const filteredClients = useMemo(() => {
    const q = clientQuery.trim().toLowerCase();
    if (!q) {
      return clients;
    }
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.clientId.toLowerCase().includes(q) ||
        c.clientId === filters.clientId
    );
  }, [clients, clientQuery, filters.clientId]);

  const now = useMemo(() => new Date(), [initiatives]);

  const summary = useMemo(() => computeBoardSummary(initiatives, now), [initiatives, now]);

  const visibleInitiatives = useMemo(() => {
    if (!member) {
      return [];
    }
    return filterInitiatives(initiatives, filters, member.uid, now);
  }, [initiatives, filters, member, now]);

  const myCount = useMemo(() => {
    if (!member) {
      return 0;
    }
    return initiatives.filter(
      (i) =>
        i.status !== 'closed' &&
        (i.ownerId === member.uid || i.collaboratorIds.includes(member.uid))
    ).length;
  }, [initiatives, member]);

  const clearFilters = () => {
    setClientQuery('');
    setFilters((prev) => ({
      ...INITIAL_BOARD_FILTERS,
      scope: prev.scope
    }));
  };

  const toggleSummaryFilter = (kind: 'blocked' | 'attention' | 'stale' | 'suggested') => {
    setFilters((prev) => {
      if (kind === 'blocked') {
        const nextHealth = prev.health === 'blocked' ? 'all' : 'blocked';
        return { ...prev, scope: 'team', health: nextHealth };
      }
      if (kind === 'attention') {
        const nextHealth = prev.health === 'attention' ? 'all' : 'attention';
        return { ...prev, scope: 'team', health: nextHealth };
      }
      if (kind === 'stale') {
        return { ...prev, scope: 'team', staleOnly: !prev.staleOnly };
      }
      return { ...prev, scope: 'team', suggestedOnly: !prev.suggestedOnly };
    });
  };

  if (!member) {
    return null;
  }

  return (
    <div>
      <header className="page-header">
        <div>
          <h1>Tablero operativo</h1>
          <p className="page-subtitle">
            Estado actual, movimientos recientes y próximos pasos de Paid Media y Redes Orgánicas.
          </p>
        </div>
        <div className="page-actions">
          <div className="segmented" role="group" aria-label="Alcance de iniciativas">
            <button
              type="button"
              aria-pressed={filters.scope === 'mine'}
              onClick={() => setFilters((prev) => ({ ...prev, scope: 'mine' }))}
            >
              Mis iniciativas ({myCount})
            </button>
            <button
              type="button"
              aria-pressed={filters.scope === 'team'}
              onClick={() => setFilters((prev) => ({ ...prev, scope: 'team' }))}
            >
              Todo el equipo
            </button>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setDialogOpen(true)}
          >
            <PlusIcon size={16} />
            <span>Nueva iniciativa</span>
          </button>
        </div>
      </header>

      {error && (
        <div className="alert alert-danger" role="alert">
          <div className="alert-content">
            <AlertTriangleIcon size={16} />
            <span>{error}</span>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setRetryTick((t) => t + 1)}
          >
            <RefreshIcon size={13} />
            <span>Reintentar</span>
          </button>
        </div>
      )}

      <div className="summary-strip" aria-label="Resumen rápido">
        <button
          type="button"
          className="summary-chip"
          aria-pressed={filters.health === 'blocked'}
          onClick={() => toggleSummaryFilter('blocked')}
        >
          <XOctagonIcon size={14} style={{ color: 'var(--color-danger)' }} />
          <span>Bloqueadas</span>
          <span className="count count-danger">{summary.blocked}</span>
        </button>

        <button
          type="button"
          className="summary-chip"
          aria-pressed={filters.health === 'attention'}
          onClick={() => toggleSummaryFilter('attention')}
        >
          <AlertTriangleIcon size={14} style={{ color: 'var(--color-warning)' }} />
          <span>En atención</span>
          <span className="count count-warning">{summary.attention}</span>
        </button>

        <button
          type="button"
          className="summary-chip"
          aria-pressed={filters.staleOnly}
          onClick={() => toggleSummaryFilter('stale')}
        >
          <ClockIcon size={14} style={{ color: 'var(--color-stale)' }} />
          <span>Sin movimiento &gt; {DEFAULT_STALE_DAYS}d</span>
          <span className="count count-stale">{summary.stale}</span>
        </button>

        <button
          type="button"
          className="summary-chip"
          aria-pressed={filters.suggestedOnly}
          onClick={() => toggleSummaryFilter('suggested')}
        >
          <SparklesIcon size={14} style={{ color: 'var(--color-ai)' }} />
          <span>Sugerencias IA</span>
          <span className="count count-ai">{summary.suggestedAi}</span>
        </button>
      </div>

      <section className="panel" aria-label="Lista de iniciativas">
        <div className="filter-bar">
          <div className="filter-row">
            <div className="filter-search">
              <SearchIcon size={15} />
              <input
                type="search"
                className="input"
                aria-label="Buscar iniciativas"
                placeholder="Buscar por título, cliente o último cambio…"
                value={filters.search}
                onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))}
              />
            </div>

            <select
              aria-label="Filtrar por vertical"
              className="select filter-select"
              value={filters.vertical}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, vertical: e.target.value as Vertical | 'all' }))
              }
            >
              <option value="all">Todas las verticales</option>
              <option value="paid_media">Paid Media</option>
              <option value="social_organic">Orgánico</option>
            </select>

            <select
              aria-label="Filtrar por estado"
              className="select filter-select"
              value={filters.status}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  status: e.target.value as InitiativeStatus | 'open_only' | 'all'
                }))
              }
            >
              <option value="open_only">Abiertas (sin cerradas)</option>
              <option value="all">Todos los estados</option>
              {INITIATIVE_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {STATUS_LABELS[st]}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por salud"
              className="select filter-select"
              value={filters.health}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  health: e.target.value as InitiativeHealth | 'all'
                }))
              }
            >
              <option value="all">Toda la salud</option>
              {INITIATIVE_HEALTHS.map((h) => (
                <option key={h} value={h}>
                  {HEALTH_LABELS[h]}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-row">
            <div className="cluster-xs">
              <input
                type="search"
                className="input input-sm"
                style={{ width: '140px' }}
                aria-label="Buscar cliente"
                placeholder="Buscar cliente…"
                value={clientQuery}
                onChange={(e) => setClientQuery(e.target.value)}
              />
              <select
                aria-label="Filtrar por cliente"
                className="select filter-select select-sm"
                value={filters.clientId}
                onChange={(e) => setFilters((prev) => ({ ...prev, clientId: e.target.value }))}
              >
                <option value="">Todos los clientes</option>
                {filteredClients.map((c) => (
                  <option key={c.clientId} value={c.clientId}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <select
              aria-label="Filtrar por responsable"
              className="select filter-select select-sm"
              value={filters.ownerId}
              onChange={(e) => setFilters((prev) => ({ ...prev, ownerId: e.target.value }))}
            >
              <option value="">Todos los responsables</option>
              {members.map((m) => (
                <option key={m.uid} value={m.uid}>
                  {m.name}
                </option>
              ))}
            </select>

            <label className="switch-label">
              <input
                type="checkbox"
                checked={filters.staleOnly}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, staleOnly: e.target.checked }))
                }
              />
              <span>Solo sin movimiento (&gt; {DEFAULT_STALE_DAYS} días)</span>
            </label>

            {hasActiveFilters(filters) && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ marginLeft: 'auto' }}
                onClick={clearFilters}
              >
                Limpiar filtros
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {[1, 2, 3, 4].map((row) => (
              <div
                key={row}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '2fr 1fr 1fr 2fr 1fr',
                  gap: '1rem',
                  alignItems: 'center'
                }}
              >
                <div className="stack-xs">
                  <div className="skeleton skeleton-sm" />
                  <div className="skeleton skeleton-line" />
                </div>
                <div className="skeleton skeleton-line" />
                <div className="skeleton skeleton-line" />
                <div className="skeleton skeleton-line" />
                <div className="skeleton skeleton-line" />
              </div>
            ))}
          </div>
        ) : visibleInitiatives.length === 0 ? (
          <div className="empty-state">
            <span className="empty-state-icon">
              <BoardIcon size={20} />
            </span>
            {initiatives.length === 0 ? (
              <>
                <h3>Todavía no hay iniciativas en el tablero</h3>
                <p>
                  Creá la primera iniciativa desde la web o sincronizá una campaña desde tu IDE
                  con el servidor MCP remoto.
                </p>
                <div className="empty-state-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setDialogOpen(true)}
                  >
                    <PlusIcon size={15} />
                    <span>Nueva iniciativa</span>
                  </button>
                  <Link to="/clients" className="btn btn-secondary">
                    Ver clientes
                  </Link>
                </div>
              </>
            ) : filters.scope === 'mine' && !hasActiveFilters(filters) ? (
              <>
                <h3>No tenés iniciativas asignadas</h3>
                <p>
                  Podés revisar el tablero completo del equipo o crear una nueva iniciativa a tu
                  nombre.
                </p>
                <div className="empty-state-actions">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setFilters((prev) => ({ ...prev, scope: 'team' }))}
                  >
                    Ver todo el equipo
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setDialogOpen(true)}
                  >
                    <PlusIcon size={15} />
                    <span>Nueva iniciativa</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <h3>Ninguna iniciativa coincide con los filtros</h3>
                <p>Probá limpiando los filtros activos o cambiando a “Todo el equipo”.</p>
                <div className="empty-state-actions">
                  <button type="button" className="btn btn-secondary" onClick={clearFilters}>
                    Limpiar filtros
                  </button>
                  {filters.scope === 'mine' && (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => setFilters((prev) => ({ ...prev, scope: 'team' }))}
                    >
                      Ver todo el equipo
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Iniciativa</th>
                  <th>Vertical</th>
                  <th>Estado y salud</th>
                  <th>Último cambio</th>
                  <th>Próximos pasos</th>
                  <th>Accesos</th>
                </tr>
              </thead>
              <tbody>
                {visibleInitiatives.map((item) => {
                  const clientName = clientsById.get(item.clientId)?.name ?? item.clientId;
                  const ownerName = membersById.get(item.ownerId)?.name ?? 'Sin asignar';
                  const stale = isInitiativeStale(item, now);
                  const staleDaysCount = daysSince(item.lastChangeAt ?? item.createdAt, now);

                  const quickLinks = item.links.slice(0, 2);
                  if (
                    item.vertical === 'social_organic' &&
                    item.organic?.gridSheetUrl &&
                    !quickLinks.some((l) => l.url === item.organic?.gridSheetUrl)
                  ) {
                    quickLinks.unshift({
                      label: 'Grilla',
                      url: item.organic.gridSheetUrl,
                      kind: 'grid_sheet'
                    });
                  }

                  return (
                    <tr key={item.initiativeId}>
                      <td>
                        <div className="init-client">
                          {clientName} · Responsable: {ownerName}
                        </div>
                        <Link
                          to={`/initiatives/${encodeURIComponent(item.initiativeId)}`}
                          className="init-title-link"
                        >
                          {item.title}
                        </Link>
                      </td>

                      <td>
                        <VerticalBadge vertical={item.vertical} />
                      </td>

                      <td>
                        <div className="stack-xs">
                          <StatusBadge status={item.status} />
                          <HealthBadge health={item.health} />
                        </div>
                      </td>

                      <td>
                        {item.lastChangeSummary ? (
                          <div>
                            <div className="last-change-summary">{item.lastChangeSummary}</div>
                            <div className="last-change-meta">
                              <span>{item.lastChangeByName ?? 'Equipo'}</span>
                              <span>·</span>
                              <span className="tabular">
                                {formatRelativeTime(item.lastChangeAt, now)}
                              </span>
                              {stale && <StaleBadge days={staleDaysCount} />}
                            </div>
                          </div>
                        ) : (
                          <div className="stack-xs">
                            <span style={{ color: 'var(--color-text-muted)', fontSize: 'var(--text-xs)' }}>
                              Sin cambios registrados
                            </span>
                            {stale && <StaleBadge days={staleDaysCount} />}
                          </div>
                        )}
                      </td>

                      <td>
                        <div className="stack-xs">
                          <span className="tabular" style={{ fontWeight: 600 }}>
                            {item.openNextStepsCount} abiertos
                          </span>
                          {item.suggestedNextStepsCount > 0 && (
                            <span className="badge badge-ai tabular">
                              <SparklesIcon size={11} />
                              <span>{item.suggestedNextStepsCount} sugeridos IA</span>
                            </span>
                          )}
                        </div>
                      </td>

                      <td>
                        <div className="stack-xs">
                          {quickLinks.length === 0 ? (
                            <span style={{ color: 'var(--color-text-muted)', fontSize: 'var(--text-xs)' }}>
                              —
                            </span>
                          ) : (
                            quickLinks.slice(0, 2).map((link) => (
                              <a
                                key={link.url}
                                href={link.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="quick-link"
                              >
                                <span>{link.label}</span>
                                <ExternalLinkIcon size={11} />
                              </a>
                            ))
                          )}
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

      <NewInitiativeDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onCreated={(id) => {
          setDialogOpen(false);
          navigate(`/initiatives/${encodeURIComponent(id)}`);
        }}
        clients={clients}
        members={members}
        defaultOwnerId={member.uid}
      />
    </div>
  );
}
