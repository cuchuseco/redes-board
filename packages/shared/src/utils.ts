import {
  DEFAULT_STALE_DAYS,
  INITIATIVE_ID_SEPARATOR,
  STALE_ELIGIBLE_STATUSES,
  type InitiativeStatus
} from './enums.js';

export const SLUG_REGEX = /^[a-z0-9-]+$/;
export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const PERIOD_REGEX = /^(\d{4}-\d{2}|always-on)$/;
export const SHA256_HEX_REGEX = /^[a-f0-9]{64}$/;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export type TimestampInput =
  | Date
  | string
  | { toDate(): Date }
  | { seconds: number; nanoseconds?: number };

export function normalizeSlug(input: string, maxLength = 80): string {
  const normalized = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');

  return normalized.slice(0, maxLength).replace(/-+$/g, '');
}

export function buildInitiativeId(clientId: string, slug: string): string {
  if (!SLUG_REGEX.test(clientId)) {
    throw new Error(`Invalid clientId slug: "${clientId}"`);
  }
  if (!SLUG_REGEX.test(slug)) {
    throw new Error(`Invalid initiative slug: "${slug}"`);
  }
  return `${clientId}${INITIATIVE_ID_SEPARATOR}${slug}`;
}

export function deriveDedupeKey(title: string, maxLength = 80): string {
  const slug = normalizeSlug(title, maxLength);
  if (slug.length > 0) {
    return slug;
  }
  let hash = 0;
  for (let i = 0; i < title.length; i += 1) {
    hash = (hash * 31 + title.charCodeAt(i)) >>> 0;
  }
  return `step-${hash.toString(36)}`;
}

export function toDateOrNull(value: TimestampInput | null | undefined): Date | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === 'string') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  if (typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function') {
    const parsed = value.toDate();
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  if (typeof value === 'object' && 'seconds' in value && typeof value.seconds === 'number') {
    const millis = value.seconds * 1000 + Math.floor((value.nanoseconds ?? 0) / 1_000_000);
    const parsed = new Date(millis);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

export function isInitiativeStale(
  input: {
    status: InitiativeStatus;
    lastChangeAt: TimestampInput | null | undefined;
    createdAt?: TimestampInput | null | undefined;
  },
  now: Date = new Date(),
  staleDays: number = DEFAULT_STALE_DAYS
): boolean {
  if (!(STALE_ELIGIBLE_STATUSES as readonly string[]).includes(input.status)) {
    return false;
  }
  const referenceDate = toDateOrNull(input.lastChangeAt) ?? toDateOrNull(input.createdAt);
  if (!referenceDate) {
    return true;
  }
  const elapsedMs = now.getTime() - referenceDate.getTime();
  return elapsedMs >= staleDays * MS_PER_DAY;
}

export interface NextStepCounters {
  openNextStepsCount: number;
  suggestedNextStepsCount: number;
  highPriorityStepsCount: number;
}

export function computeNextStepCounters(
  steps: Array<{ status?: string; priority?: string }>
): NextStepCounters {
  let openNextStepsCount = 0;
  let suggestedNextStepsCount = 0;
  let highPriorityStepsCount = 0;

  for (const step of steps) {
    if (step.status === 'suggested') {
      openNextStepsCount += 1;
      suggestedNextStepsCount += 1;
      if (step.priority === 'high') {
        highPriorityStepsCount += 1;
      }
    } else if (step.status === 'accepted') {
      openNextStepsCount += 1;
      if (step.priority === 'high') {
        highPriorityStepsCount += 1;
      }
    }
  }

  return {
    openNextStepsCount,
    suggestedNextStepsCount,
    highPriorityStepsCount
  };
}
