import type {
  ChangeSource,
  ClientIde,
  InitiativeHealth,
  InitiativeStatus,
  MemberRole,
  NextStepOrigin,
  NextStepPriority,
  NextStepStatus,
  Vertical
} from '@redes-board/shared';
import {
  CHANGE_SOURCE_LABELS,
  HEALTH_LABELS,
  IDE_LABELS,
  PRIORITY_LABELS,
  ROLE_LABELS,
  STATUS_LABELS,
  STEP_STATUS_LABELS,
  VERTICAL_LABELS
} from '../lib/format';
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  ClockIcon,
  SparklesIcon,
  UserIcon,
  XOctagonIcon
} from './Icons';

export function VerticalBadge({ vertical }: { vertical: Vertical }) {
  const cls = vertical === 'paid_media' ? 'badge badge-paid' : 'badge badge-organic';
  return <span className={cls}>{VERTICAL_LABELS[vertical]}</span>;
}

export function StatusBadge({ status }: { status: InitiativeStatus }) {
  return <span className={`badge badge-status-${status}`}>{STATUS_LABELS[status]}</span>;
}

export function HealthBadge({ health }: { health: InitiativeHealth }) {
  const icon =
    health === 'on_track' ? (
      <CheckCircleIcon size={12} />
    ) : health === 'attention' ? (
      <AlertTriangleIcon size={12} />
    ) : (
      <XOctagonIcon size={12} />
    );
  return (
    <span className={`badge badge-${health}`}>
      {icon}
      <span>{HEALTH_LABELS[health]}</span>
    </span>
  );
}

export function StaleBadge({ days }: { days: number | null }) {
  const label = days === null ? 'Sin cambios' : `Sin mov. ${days}d`;
  return (
    <span className="badge badge-stale" title="Iniciativa abierta sin movimiento hace más de 7 días">
      <ClockIcon size={12} />
      <span className="tabular">{label}</span>
    </span>
  );
}

export function OriginBadge({ origin }: { origin: NextStepOrigin }) {
  if (origin === 'ai_suggested') {
    return (
      <span className="badge badge-ai">
        <SparklesIcon size={12} />
        <span>Sugerido por IA</span>
      </span>
    );
  }
  return (
    <span className="badge badge-neutral">
      <UserIcon size={12} />
      <span>Confirmado / Humano</span>
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: NextStepPriority }) {
  const cls =
    priority === 'high'
      ? 'badge badge-blocked'
      : priority === 'medium'
        ? 'badge badge-attention'
        : 'badge badge-neutral';
  return <span className={cls}>Prioridad {PRIORITY_LABELS[priority].toLowerCase()}</span>;
}

export function StepStatusBadge({ status }: { status: NextStepStatus }) {
  const cls =
    status === 'suggested'
      ? 'badge badge-ai'
      : status === 'accepted'
        ? 'badge badge-status-active'
        : status === 'done'
          ? 'badge badge-on_track'
          : 'badge badge-neutral';
  return <span className={cls}>{STEP_STATUS_LABELS[status]}</span>;
}

export function ChangeSourceBadge({ source, ide }: { source: ChangeSource; ide: ClientIde }) {
  const cls =
    source === 'mcp_agent'
      ? 'badge badge-ai'
      : source === 'platform_audit'
        ? 'badge badge-attention'
        : 'badge badge-neutral';
  const text =
    source === 'mcp_agent' && ide !== 'web'
      ? `${CHANGE_SOURCE_LABELS[source]} · ${IDE_LABELS[ide]}`
      : CHANGE_SOURCE_LABELS[source];
  return <span className={cls}>{text}</span>;
}

export function RoleBadge({ role }: { role: MemberRole }) {
  const cls =
    role === 'admin'
      ? 'badge badge-status-active'
      : role === 'paid'
        ? 'badge badge-paid'
        : 'badge badge-organic';
  return <span className={cls}>{ROLE_LABELS[role]}</span>;
}
