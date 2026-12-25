import {
  NEXT_STEP_PRIORITIES,
  toDateOrNull,
  type Member,
  type NextStepPriority,
  type NextStepStatus
} from '@redes-board/shared';
import { useMemo, useState, type FormEvent } from 'react';
import {
  addManualNextStep,
  getFriendlyErrorMessage,
  updateNextStepWeb,
  type NextStepRecord
} from '../lib/firestoreData';
import { PRIORITY_LABELS } from '../lib/format';
import { OriginBadge, PriorityBadge, StepStatusBadge } from './Badges';
import { BanIcon, CheckIcon, ChevronDownIcon, PlusIcon } from './Icons';

interface NextStepsPanelProps {
  initiativeId: string;
  steps: NextStepRecord[];
  members: Member[];
  currentMember: Member;
}

const PRIORITY_WEIGHT: Record<NextStepPriority, number> = {
  high: 0,
  medium: 1,
  low: 2
};

export function NextStepsPanel({
  initiativeId,
  steps,
  members,
  currentMember
}: NextStepsPanelProps) {
  const [showClosed, setShowClosed] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [busyStepId, setBusyStepId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Add manual step form state
  const [title, setTitle] = useState('');
  const [rationale, setRationale] = useState('');
  const [priority, setPriority] = useState<NextStepPriority>('medium');
  const [assigneeId, setAssigneeId] = useState<string>(currentMember.uid);
  const [dueDate, setDueDate] = useState('');
  const [adding, setAdding] = useState(false);

  const activeMembers = useMemo(() => members.filter((m) => m.active), [members]);

  const { openSteps, closedSteps, suggestedCount } = useMemo(() => {
    const open: NextStepRecord[] = [];
    const closed: NextStepRecord[] = [];
    let suggested = 0;

    for (const s of steps) {
      if (s.status === 'done' || s.status === 'dismissed') {
        closed.push(s);
      } else {
        open.push(s);
        if (s.status === 'suggested') {
          suggested += 1;
        }
      }
    }

    open.sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === 'suggested' ? -1 : 1;
      }
      if (a.priority !== b.priority) {
        return PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
      }
      return (toDateOrNull(b.updatedAt)?.getTime() ?? 0) - (toDateOrNull(a.updatedAt)?.getTime() ?? 0);
    });

    closed.sort(
      (a, b) =>
        (toDateOrNull(b.completedAt ?? b.updatedAt)?.getTime() ?? 0) -
        (toDateOrNull(a.completedAt ?? a.updatedAt)?.getTime() ?? 0)
    );

    return { openSteps: open, closedSteps: closed, suggestedCount: suggested };
  }, [steps]);

  const handleUpdate = async (
    stepId: string,
    patch: Partial<{
      status: NextStepStatus;
      priority: NextStepPriority;
      assigneeId: string | null;
      dueDate: string | null;
    }>
  ) => {
    setError(null);
    setBusyStepId(stepId);
    try {
      await updateNextStepWeb(initiativeId, stepId, currentMember, patch);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, 'No se pudo actualizar el paso.'));
    } finally {
      setBusyStepId(null);
    }
  };

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError('Escribí el título del próximo paso.');
      return;
    }
    setAdding(true);
    try {
      await addManualNextStep(initiativeId, currentMember, {
        title,
        rationale,
        priority,
        assigneeId: assigneeId || null,
        dueDate: dueDate || null
      });
      setTitle('');
      setRationale('');
      setPriority('medium');
      setDueDate('');
      setShowAddForm(false);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, 'No se pudo agregar el paso manual.'));
    } finally {
      setAdding(false);
    }
  };

  return (
    <section className="panel" aria-labelledby="next-steps-heading">
      <div className="panel-header">
        <div className="cluster-xs">
          <h2 id="next-steps-heading">Próximos pasos</h2>
          <span className="badge badge-neutral tabular">{openSteps.length} abiertos</span>
          {suggestedCount > 0 && (
            <span className="badge badge-ai tabular">{suggestedCount} sugeridos por IA</span>
          )}
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setShowAddForm((prev) => !prev)}
        >
          <PlusIcon size={14} />
          <span>Agregar paso manual</span>
        </button>
      </div>

      {error && (
        <div style={{ padding: '0.75rem 1.25rem 0' }}>
          <div className="alert alert-danger" role="alert" style={{ marginBottom: 0 }}>
            <span>{error}</span>
          </div>
        </div>
      )}

      {showAddForm && (
        <form
          className="inline-form"
          style={{ borderTop: 0, borderBottom: '1px solid var(--color-border)', borderRadius: 0 }}
          onSubmit={(e) => void handleAdd(e)}
        >
          <div className="form-grid">
            <div className="field span-2">
              <label htmlFor="ns-title">Acción</label>
              <input
                id="ns-title"
                className="input"
                type="text"
                maxLength={200}
                placeholder="Ej. Confirmar presupuesto de cierre con coordinación"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>
            <div className="field span-2">
              <label htmlFor="ns-rationale">Contexto / motivo (opcional)</label>
              <input
                id="ns-rationale"
                className="input"
                type="text"
                maxLength={1000}
                placeholder="Por qué es importante ejecutar este paso."
                value={rationale}
                onChange={(e) => setRationale(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="ns-priority">Prioridad</label>
              <select
                id="ns-priority"
                className="select"
                value={priority}
                onChange={(e) => setPriority(e.target.value as NextStepPriority)}
              >
                {NEXT_STEP_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_LABELS[p]}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="ns-assignee">Responsable</label>
              <select
                id="ns-assignee"
                className="select"
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
              >
                <option value="">Sin asignar</option>
                {activeMembers.map((m) => (
                  <option key={m.uid} value={m.uid}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="ns-due">Fecha objetivo (opcional)</label>
              <input
                id="ns-due"
                className="input tabular"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowAddForm(false)}
              disabled={adding}
            >
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={adding}>
              {adding ? 'Guardando…' : 'Guardar paso'}
            </button>
          </div>
        </form>
      )}

      {openSteps.length === 0 ? (
        <div className="empty-state" style={{ padding: '1.75rem 1.25rem' }}>
          <p>No hay próximos pasos abiertos. Podés agregar uno manual o sincronizar desde tu IDE.</p>
        </div>
      ) : (
        <div className="step-list">
          {openSteps.map((step) => {
            const busy = busyStepId === step.stepId;
            return (
              <div key={step.stepId} className="step-row">
                <div className="cluster-xs">
                  <OriginBadge origin={step.origin} />
                  <StepStatusBadge status={step.status} />
                  <PriorityBadge priority={step.priority} />
                </div>

                <div className="step-title">{step.title}</div>
                {step.rationale && <p className="step-rationale">{step.rationale}</p>}

                <div className="step-controls">
                  <div className="cluster-xs">
                    <select
                      aria-label={`Prioridad de ${step.title}`}
                      className="select select-sm"
                      style={{ width: 'auto' }}
                      value={step.priority}
                      disabled={busy}
                      onChange={(e) =>
                        void handleUpdate(step.stepId, {
                          priority: e.target.value as NextStepPriority
                        })
                      }
                    >
                      {NEXT_STEP_PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          Prioridad {PRIORITY_LABELS[p].toLowerCase()}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label={`Responsable de ${step.title}`}
                      className="select select-sm"
                      style={{ width: 'auto' }}
                      value={step.assigneeId ?? ''}
                      disabled={busy}
                      onChange={(e) =>
                        void handleUpdate(step.stepId, {
                          assigneeId: e.target.value || null
                        })
                      }
                    >
                      <option value="">Sin asignar</option>
                      {members.map((m) => (
                        <option key={m.uid} value={m.uid}>
                          {m.name}
                        </option>
                      ))}
                    </select>

                    <input
                      aria-label={`Fecha objetivo de ${step.title}`}
                      className="input input-sm tabular"
                      style={{ width: 'auto' }}
                      type="date"
                      value={step.dueDate ?? ''}
                      disabled={busy}
                      onChange={(e) =>
                        void handleUpdate(step.stepId, {
                          dueDate: e.target.value || null
                        })
                      }
                    />
                  </div>

                  <div className="cluster-xs">
                    {step.status === 'suggested' && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={busy}
                        onClick={() => void handleUpdate(step.stepId, { status: 'accepted' })}
                      >
                        <CheckIcon size={13} />
                        <span>Aceptar</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-success btn-sm"
                      disabled={busy}
                      onClick={() => void handleUpdate(step.stepId, { status: 'done' })}
                    >
                      <CheckIcon size={13} />
                      <span>Completar</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={busy}
                      onClick={() => void handleUpdate(step.stepId, { status: 'dismissed' })}
                    >
                      <BanIcon size={13} />
                      <span>Descartar</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {closedSteps.length > 0 && (
        <div style={{ borderTop: '1px solid var(--color-border)' }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{
              width: '100%',
              justifyContent: 'space-between',
              padding: '0.625rem 1.25rem',
              borderRadius: '0 0 12px 12px'
            }}
            aria-expanded={showClosed}
            onClick={() => setShowClosed((prev) => !prev)}
          >
            <span>Pasos cerrados ({closedSteps.length})</span>
            <ChevronDownIcon
              size={15}
              style={{
                transform: showClosed ? 'rotate(180deg)' : 'rotate(0deg)',
                transition: 'transform 150ms ease'
              }}
            />
          </button>

          {showClosed && (
            <div className="step-list" style={{ borderTop: '1px solid var(--color-border)' }}>
              {closedSteps.map((step) => (
                <div key={step.stepId} className="step-row closed">
                  <div className="cluster-xs">
                    <OriginBadge origin={step.origin} />
                    <StepStatusBadge status={step.status} />
                  </div>
                  <div className="step-title" style={{ textDecoration: step.status === 'dismissed' ? 'line-through' : 'none' }}>
                    {step.title}
                  </div>
                  {step.rationale && <p className="step-rationale">{step.rationale}</p>}
                  <div className="cluster-xs">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={busyStepId === step.stepId}
                      onClick={() => void handleUpdate(step.stepId, { status: 'accepted' })}
                    >
                      Reabrir
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
