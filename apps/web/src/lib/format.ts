import {
  toDateOrNull,
  type ChangeCategory,
  type ChangeSource,
  type ClientIde,
  type InitiativeHealth,
  type InitiativeStatus,
  type LinkKind,
  type MemberRole,
  type NextStepPriority,
  type NextStepStatus,
  type TimestampInput,
  type Vertical
} from '@redes-board/shared';

export const VERTICAL_LABELS: Record<Vertical, string> = {
  paid_media: 'Paid Media',
  social_organic: 'Orgánico'
};

export const STATUS_LABELS: Record<InitiativeStatus, string> = {
  briefing: 'Briefing',
  active: 'Activa',
  paused: 'Pausada',
  review: 'En revisión',
  closed: 'Cerrada'
};

export const HEALTH_LABELS: Record<InitiativeHealth, string> = {
  on_track: 'En curso',
  attention: 'En atención',
  blocked: 'Bloqueada'
};

export const CHANGE_CATEGORY_LABELS: Record<ChangeCategory, string> = {
  brief: 'Brief',
  config: 'Configuración',
  budget: 'Presupuesto',
  creative: 'Creatividades',
  grid: 'Grilla',
  analysis: 'Análisis',
  decision: 'Decisión',
  status: 'Estado'
};

export const CHANGE_SOURCE_LABELS: Record<ChangeSource, string> = {
  mcp_agent: 'Agente MCP',
  web_ui: 'Web',
  platform_audit: 'Auditoría plataforma'
};

export const IDE_LABELS: Record<ClientIde, string> = {
  'claude-code': 'Claude Code',
  cursor: 'Cursor',
  antigravity: 'Antigravity',
  other: 'Otro IDE',
  web: 'Web'
};

export const PRIORITY_LABELS: Record<NextStepPriority, string> = {
  high: 'Alta',
  medium: 'Media',
  low: 'Baja'
};

export const STEP_STATUS_LABELS: Record<NextStepStatus, string> = {
  suggested: 'Sugerido',
  accepted: 'Aceptado',
  done: 'Completado',
  dismissed: 'Descartado'
};

export const LINK_KIND_LABELS: Record<LinkKind, string> = {
  plan_sheet: 'Plan de pauta',
  grid_sheet: 'Grilla de contenidos',
  hub_report: 'Reporte Hub',
  drive: 'Google Drive',
  ad_account: 'Cuenta publicitaria',
  other: 'Enlace'
};

export const ROLE_LABELS: Record<MemberRole, string> = {
  admin: 'Admin',
  paid: 'Paid Media',
  organic: 'Orgánico'
};

const MS_PER_MINUTE = 60 * 1000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;
const MS_PER_DAY = 24 * MS_PER_HOUR;

export function daysSince(
  value: TimestampInput | null | undefined,
  now: Date = new Date()
): number | null {
  const date = toDateOrNull(value);
  if (!date) {
    return null;
  }
  const diff = now.getTime() - date.getTime();
  return Math.max(0, Math.floor(diff / MS_PER_DAY));
}

export function formatRelativeTime(
  value: TimestampInput | null | undefined,
  now: Date = new Date()
): string {
  const date = toDateOrNull(value);
  if (!date) {
    return 'Sin cambios';
  }
  const diffMs = now.getTime() - date.getTime();
  if (diffMs < MS_PER_MINUTE) {
    return 'Hace instantes';
  }
  if (diffMs < MS_PER_HOUR) {
    const mins = Math.floor(diffMs / MS_PER_MINUTE);
    return `Hace ${mins} min`;
  }
  if (diffMs < MS_PER_DAY) {
    const hours = Math.floor(diffMs / MS_PER_HOUR);
    return `Hace ${hours} h`;
  }
  const days = Math.floor(diffMs / MS_PER_DAY);
  if (days === 1) {
    return 'Hace 1 día';
  }
  if (days < 30) {
    return `Hace ${days} días`;
  }
  return new Intl.DateTimeFormat('es-AR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(date);
}

export function formatDateTime(value: TimestampInput | null | undefined): string {
  const date = toDateOrNull(value);
  if (!date) {
    return '—';
  }
  return new Intl.DateTimeFormat('es-AR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
}

export function formatIsoDate(value: string | null | undefined): string {
  if (!value) {
    return '—';
  }
  const [y, m, d] = value.split('-');
  if (!y || !m || !d) {
    return value;
  }
  return `${d}/${m}/${y}`;
}

export function formatCurrency(
  amount: number | null | undefined,
  currency: string | null | undefined
): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return 'Sin definir';
  }
  const code = (currency || 'ARS').toUpperCase();
  try {
    return new Intl.NumberFormat('es-AR', {
      style: 'currency',
      currency: code,
      maximumFractionDigits: 0
    }).format(amount);
  } catch {
    return `${code} ${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(amount)}`;
  }
}
