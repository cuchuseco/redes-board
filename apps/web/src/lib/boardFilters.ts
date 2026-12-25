import {
  DEFAULT_STALE_DAYS,
  isInitiativeStale,
  type Initiative,
  type InitiativeHealth,
  type InitiativeStatus,
  type Vertical
} from '@redes-board/shared';

export type BoardScope = 'mine' | 'team';

export interface BoardFilters {
  scope: BoardScope;
  vertical: Vertical | 'all';
  clientId: string;
  status: InitiativeStatus | 'open_only' | 'all';
  health: InitiativeHealth | 'all';
  ownerId: string;
  staleOnly: boolean;
  suggestedOnly: boolean;
  search: string;
}

export const INITIAL_BOARD_FILTERS: BoardFilters = {
  scope: 'team',
  vertical: 'all',
  clientId: '',
  status: 'open_only',
  health: 'all',
  ownerId: '',
  staleOnly: false,
  suggestedOnly: false,
  search: ''
};

export interface BoardSummary {
  blocked: number;
  attention: number;
  stale: number;
  suggestedAi: number;
}

export function getDefaultBoardScope(
  initiatives: Initiative[],
  currentUid: string
): BoardScope {
  const hasAssigned = initiatives.some(
    (item) => item.ownerId === currentUid || item.collaboratorIds.includes(currentUid)
  );
  return hasAssigned ? 'mine' : 'team';
}

export function hasActiveFilters(filters: BoardFilters): boolean {
  return (
    filters.vertical !== 'all' ||
    filters.clientId !== '' ||
    filters.status !== 'open_only' ||
    filters.health !== 'all' ||
    filters.ownerId !== '' ||
    filters.staleOnly ||
    filters.suggestedOnly ||
    filters.search.trim() !== ''
  );
}

export function filterInitiatives(
  initiatives: Initiative[],
  filters: BoardFilters,
  currentUid: string,
  now: Date = new Date(),
  staleDays: number = DEFAULT_STALE_DAYS
): Initiative[] {
  const term = filters.search.trim().toLowerCase();

  return initiatives.filter((item) => {
    if (filters.scope === 'mine') {
      const isMine =
        item.ownerId === currentUid || item.collaboratorIds.includes(currentUid);
      if (!isMine) {
        return false;
      }
    }

    if (filters.vertical !== 'all' && item.vertical !== filters.vertical) {
      return false;
    }

    if (filters.clientId && item.clientId !== filters.clientId) {
      return false;
    }

    if (filters.status === 'open_only') {
      if (item.status === 'closed') {
        return false;
      }
    } else if (filters.status !== 'all' && item.status !== filters.status) {
      return false;
    }

    if (filters.health !== 'all' && item.health !== filters.health) {
      return false;
    }

    if (filters.ownerId && item.ownerId !== filters.ownerId) {
      return false;
    }

    if (filters.staleOnly && !isInitiativeStale(item, now, staleDays)) {
      return false;
    }

    if (filters.suggestedOnly && item.suggestedNextStepsCount <= 0) {
      return false;
    }

    if (term) {
      const hay = `${item.title} ${item.clientId} ${item.slug} ${item.currentStateSummary} ${item.lastChangeSummary ?? ''}`.toLowerCase();
      if (!hay.includes(term)) {
        return false;
      }
    }

    return true;
  });
}

export function computeBoardSummary(
  initiatives: Initiative[],
  now: Date = new Date(),
  staleDays: number = DEFAULT_STALE_DAYS
): BoardSummary {
  let blocked = 0;
  let attention = 0;
  let stale = 0;
  let suggestedAi = 0;

  for (const item of initiatives) {
    if (item.status === 'closed') {
      continue;
    }
    if (item.health === 'blocked') {
      blocked += 1;
    } else if (item.health === 'attention') {
      attention += 1;
    }
    if (isInitiativeStale(item, now, staleDays)) {
      stale += 1;
    }
    suggestedAi += item.suggestedNextStepsCount;
  }

  return { blocked, attention, stale, suggestedAi };
}
