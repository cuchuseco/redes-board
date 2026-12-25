import type { Initiative } from '@redes-board/shared';
import { describe, expect, it } from 'vitest';
import {
  computeBoardSummary,
  filterInitiatives,
  getDefaultBoardScope,
  INITIAL_BOARD_FILTERS
} from '../src/lib/boardFilters';
import { formatCurrency, formatRelativeTime } from '../src/lib/format';
import { buildIdeSnippet } from '../src/lib/mcpSnippets';
import { matchRoute } from '../src/lib/router';

const NOW = new Date('2026-12-25T16:00:00Z');
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 24 * 60 * 60 * 1000);

function makeInit(overrides: Partial<Initiative> & Pick<Initiative, 'initiativeId' | 'clientId' | 'slug' | 'vertical' | 'title'>): Initiative {
  return {
    ownerId: 'uid-a',
    collaboratorIds: [],
    status: 'active',
    health: 'on_track',
    currentStateSummary: '',
    links: [],
    paid: overrides.vertical === 'paid_media' ? { platforms: ['meta_ads'], adAccountIds: [], externalCampaignIds: [] } : null,
    organic: overrides.vertical === 'social_organic' ? { channels: ['instagram'], period: '2026-12', contentPillars: [] } : null,
    lastChangeAt: daysAgo(1),
    lastChangeById: 'uid-a',
    lastChangeByName: 'Ana',
    lastChangeSummary: 'Actualización',
    openNextStepsCount: 0,
    suggestedNextStepsCount: 0,
    highPriorityStepsCount: 0,
    createdAt: daysAgo(15),
    updatedAt: daysAgo(1),
    ...overrides
  };
}

const SAMPLE: Initiative[] = [
  makeInit({
    initiativeId: 'cli-a__camp-1',
    clientId: 'cli-a',
    slug: 'camp-1',
    vertical: 'paid_media',
    title: 'Campaña Lanzamiento',
    ownerId: 'uid-a',
    status: 'active',
    health: 'on_track',
    suggestedNextStepsCount: 2,
    openNextStepsCount: 3
  }),
  makeInit({
    initiativeId: 'cli-b__org-1',
    clientId: 'cli-b',
    slug: 'org-1',
    vertical: 'social_organic',
    title: 'Redes Orgánicas Diciembre',
    ownerId: 'uid-b',
    collaboratorIds: ['uid-a'],
    status: 'active',
    health: 'attention',
    lastChangeAt: daysAgo(10),
    suggestedNextStepsCount: 1,
    openNextStepsCount: 1
  }),
  makeInit({
    initiativeId: 'cli-b__camp-2',
    clientId: 'cli-b',
    slug: 'camp-2',
    vertical: 'paid_media',
    title: 'Remarketing Q4',
    ownerId: 'uid-c',
    status: 'review',
    health: 'blocked',
    lastChangeAt: daysAgo(2)
  }),
  makeInit({
    initiativeId: 'cli-a__cerrada',
    clientId: 'cli-a',
    slug: 'cerrada',
    vertical: 'paid_media',
    title: 'Campaña Anterior',
    ownerId: 'uid-a',
    status: 'closed',
    health: 'on_track',
    lastChangeAt: daysAgo(20),
    suggestedNextStepsCount: 5
  })
];

describe('boardFilters', () => {
  it('calcula el scope por defecto según asignaciones', () => {
    expect(getDefaultBoardScope(SAMPLE, 'uid-a')).toBe('mine');
    expect(getDefaultBoardScope(SAMPLE, 'uid-sin-nada')).toBe('team');
  });

  it('oculta cerradas por defecto y permite filtrar por mine/team', () => {
    const teamOpen = filterInitiatives(SAMPLE, INITIAL_BOARD_FILTERS, 'uid-a', NOW);
    expect(teamOpen.map((i) => i.initiativeId)).toEqual([
      'cli-a__camp-1',
      'cli-b__org-1',
      'cli-b__camp-2'
    ]);

    const mineOpen = filterInitiatives(
      SAMPLE,
      { ...INITIAL_BOARD_FILTERS, scope: 'mine' },
      'uid-a',
      NOW
    );
    expect(mineOpen.map((i) => i.initiativeId)).toEqual(['cli-a__camp-1', 'cli-b__org-1']);

    const withClosed = filterInitiatives(
      SAMPLE,
      { ...INITIAL_BOARD_FILTERS, status: 'all' },
      'uid-a',
      NOW
    );
    expect(withClosed).toHaveLength(4);
  });

  it('combina filtros de vertical, cliente, salud, staleOnly y suggestedOnly', () => {
    expect(
      filterInitiatives(
        SAMPLE,
        { ...INITIAL_BOARD_FILTERS, vertical: 'social_organic', staleOnly: true },
        'uid-a',
        NOW
      ).map((i) => i.initiativeId)
    ).toEqual(['cli-b__org-1']);

    expect(
      filterInitiatives(
        SAMPLE,
        { ...INITIAL_BOARD_FILTERS, clientId: 'cli-b', health: 'blocked' },
        'uid-a',
        NOW
      ).map((i) => i.initiativeId)
    ).toEqual(['cli-b__camp-2']);

    expect(
      filterInitiatives(
        SAMPLE,
        { ...INITIAL_BOARD_FILTERS, suggestedOnly: true },
        'uid-a',
        NOW
      ).map((i) => i.initiativeId)
    ).toEqual(['cli-a__camp-1', 'cli-b__org-1']);
  });

  it('calcula resumen excluyendo iniciativas cerradas', () => {
    expect(computeBoardSummary(SAMPLE, NOW)).toEqual({
      blocked: 1,
      attention: 1,
      stale: 1,
      suggestedAi: 3
    });
  });
});

describe('mcpSnippets', () => {
  it('genera snippets JSON válidos por IDE según DOC-REF-025', () => {
    const claude = JSON.parse(buildIdeSnippet('claude-code', 'https://demo.app/mcp').json);
    expect(claude.mcpServers['redes-board'].type).toBe('http');
    expect(claude.mcpServers['redes-board'].url).toBe('https://demo.app/mcp');
    expect(claude.mcpServers['redes-board'].headers.Authorization).toBe(
      'Bearer ${REDES_BOARD_TOKEN}'
    );

    const cursor = JSON.parse(buildIdeSnippet('cursor', 'https://demo.app/mcp').json);
    expect(cursor.mcpServers['redes-board'].headers.Authorization).toBe(
      'Bearer ${env:REDES_BOARD_TOKEN}'
    );

    const agy = JSON.parse(buildIdeSnippet('antigravity', 'https://demo.app/mcp').json);
    expect(agy.mcpServers['redes-board'].serverUrl).toBe('https://demo.app/mcp');
  });
});

describe('router', () => {
  it('resuelve las 6 rutas documentadas y fallback', () => {
    expect(matchRoute('/')).toEqual({ name: 'board' });
    expect(matchRoute('/login')).toEqual({ name: 'login' });
    expect(matchRoute('/clients/')).toEqual({ name: 'clients' });
    expect(matchRoute('/settings/mcp')).toEqual({ name: 'settings_mcp' });
    expect(matchRoute('/settings/team')).toEqual({ name: 'settings_team' });
    expect(matchRoute('/initiatives/cli-a__camp-1')).toEqual({
      name: 'initiative_detail',
      initiativeId: 'cli-a__camp-1'
    });
    expect(matchRoute('/ruta-inexistente')).toEqual({ name: 'not_found' });
  });
});

describe('format', () => {
  it('formatea tiempos relativos y moneda', () => {
    expect(formatRelativeTime(null, NOW)).toBe('Sin cambios');
    expect(formatRelativeTime(daysAgo(1), NOW)).toBe('Hace 1 día');
    expect(formatRelativeTime(daysAgo(5), NOW)).toBe('Hace 5 días');
    expect(formatCurrency(null, 'ARS')).toBe('Sin definir');
    expect(formatCurrency(200000, 'ARS')).toContain('200.000');
  });
});
