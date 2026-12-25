import { describe, expect, it } from 'vitest';
import {
  buildInitiativeId,
  ChangeSchema,
  ClientSchema,
  computeNextStepCounters,
  deriveDedupeKey,
  GetInitiativeInputSchema,
  InitiativeSchema,
  isInitiativeStale,
  LogChangeInputSchema,
  MemberSchema,
  NextStepSchema,
  normalizeSlug,
  SyncNextStepsInputSchema,
  UpsertInitiativeInputSchema
} from '../src/index.js';

const NOW = new Date('2026-12-24T12:00:00Z');

describe('utils', () => {
  it('normaliza slugs quitando acentos y símbolos', () => {
    expect(normalizeSlug('Lanzamiento Diseño Web Nov 26!')).toBe('lanzamiento-diseno-web-nov-26');
    expect(normalizeSlug('  ALPI / EMAE  ')).toBe('alpi-emae');
  });

  it('construye initiativeId determinístico y valida slugs', () => {
    expect(buildInitiativeId('cliente-ejemplo', '2026-11-lanzamiento')).toBe(
      'cliente-ejemplo__2026-11-lanzamiento'
    );
    expect(() => buildInitiativeId('Cliente Malo', 'ok')).toThrow();
  });

  it('deriva dedupeKey estable incluso sin caracteres ASCII', () => {
    expect(deriveDedupeKey('Pausar creatividad A y probar variante B')).toBe(
      'pausar-creatividad-a-y-probar-variante-b'
    );
    expect(deriveDedupeKey('🚀')).toMatch(/^step-[a-z0-9]+$/);
  });

  it('evalúa staleness solo en estados abiertos y con límite de 7 días', () => {
    const eightDaysAgo = new Date(NOW.getTime() - 8 * 24 * 60 * 60 * 1000);
    const sixDaysAgo = new Date(NOW.getTime() - 6 * 24 * 60 * 60 * 1000);

    expect(isInitiativeStale({ status: 'active', lastChangeAt: eightDaysAgo }, NOW)).toBe(true);
    expect(isInitiativeStale({ status: 'active', lastChangeAt: sixDaysAgo }, NOW)).toBe(false);
    expect(isInitiativeStale({ status: 'paused', lastChangeAt: eightDaysAgo }, NOW)).toBe(false);
    expect(isInitiativeStale({ status: 'closed', lastChangeAt: eightDaysAgo }, NOW)).toBe(false);
    expect(isInitiativeStale({ status: 'briefing', lastChangeAt: null, createdAt: null }, NOW)).toBe(true);
    expect(
      isInitiativeStale({ status: 'review', lastChangeAt: null, createdAt: sixDaysAgo }, NOW)
    ).toBe(false);
  });

  it('calcula contadores de próximos pasos abiertos, sugeridos y alta prioridad', () => {
    expect(
      computeNextStepCounters([
        { status: 'suggested', priority: 'high' },
        { status: 'suggested', priority: 'low' },
        { status: 'accepted', priority: 'high' },
        { status: 'accepted', priority: 'medium' },
        { status: 'done', priority: 'high' },
        { status: 'dismissed', priority: 'high' }
      ])
    ).toEqual({
      openNextStepsCount: 4,
      suggestedNextStepsCount: 2,
      highPriorityStepsCount: 2
    });
  });
});

describe('Firestore schemas', () => {
  it('valida MemberSchema y ClientSchema', () => {
    expect(
      MemberSchema.safeParse({
        uid: 'uid-1',
        name: 'Ana Analista',
        email: 'ana@example.com',
        role: 'paid',
        active: true,
        createdAt: NOW,
        updatedAt: NOW
      }).success
    ).toBe(true);

    expect(
      ClientSchema.safeParse({
        clientId: 'cliente-ejemplo',
        name: 'Cliente Ejemplo',
        driveUrl: 'http://inseguro.example.com',
        createdBy: 'uid-1',
        createdAt: NOW,
        updatedAt: NOW
      }).success
    ).toBe(false);
  });

  it('valida InitiativeSchema paid_media y social_organic', () => {
    const base = {
      clientId: 'cliente-ejemplo',
      title: 'Campaña Noviembre',
      ownerId: 'uid-1',
      collaboratorIds: [],
      status: 'active' as const,
      health: 'on_track' as const,
      currentStateSummary: 'En marcha.',
      links: [
        {
          label: 'Plan',
          url: 'https://docs.google.com/spreadsheets/d/EXAMPLE',
          kind: 'plan_sheet' as const
        }
      ],
      lastChangeAt: NOW,
      lastChangeById: 'uid-1',
      lastChangeByName: 'Ana Analista',
      lastChangeSummary: 'Alta inicial',
      openNextStepsCount: 1,
      suggestedNextStepsCount: 1,
      highPriorityStepsCount: 0,
      createdAt: NOW,
      updatedAt: NOW
    };

    const paidOk = InitiativeSchema.safeParse({
      ...base,
      initiativeId: 'cliente-ejemplo__2026-11-lanzamiento',
      slug: '2026-11-lanzamiento',
      vertical: 'paid_media',
      paid: {
        platforms: ['meta_ads'],
        budget: 200000,
        currency: 'ARS',
        startDate: '2026-11-01',
        endDate: '2026-11-30',
        adAccountIds: ['act_000000000'],
        externalCampaignIds: ['120000000000']
      },
      organic: null
    });
    expect(paidOk.success).toBe(true);

    const organicOk = InitiativeSchema.safeParse({
      ...base,
      initiativeId: 'cliente-ejemplo__org-2026-12',
      slug: 'org-2026-12',
      vertical: 'social_organic',
      paid: null,
      organic: {
        channels: ['instagram', 'linkedin'],
        period: '2026-12',
        gridSheetUrl: 'https://docs.google.com/spreadsheets/d/GRID',
        contentPillars: ['educativo']
      }
    });
    expect(organicOk.success).toBe(true);

    // Rechaza mezcla de bloques paid + organic
    const mixed = InitiativeSchema.safeParse({
      ...base,
      initiativeId: 'cliente-ejemplo__org-2026-12',
      slug: 'org-2026-12',
      vertical: 'social_organic',
      paid: { platforms: ['meta_ads'], adAccountIds: [], externalCampaignIds: [] },
      organic: { channels: ['instagram'], period: '2026-12', contentPillars: [] }
    });
    expect(mixed.success).toBe(false);

    // Rechaza initiativeId inconsistente
    const badId = InitiativeSchema.safeParse({
      ...base,
      initiativeId: 'otro__2026-11-lanzamiento',
      slug: '2026-11-lanzamiento',
      vertical: 'paid_media',
      paid: { platforms: ['meta_ads'], adAccountIds: [], externalCampaignIds: [] },
      organic: null
    });
    expect(badId.success).toBe(false);

    // Rechaza URL javascript:
    const badUrl = InitiativeSchema.safeParse({
      ...base,
      initiativeId: 'cliente-ejemplo__2026-11-lanzamiento',
      slug: '2026-11-lanzamiento',
      vertical: 'paid_media',
      links: [{ label: 'Mal', url: 'javascript:alert(1)', kind: 'other' }],
      paid: { platforms: ['meta_ads'], adAccountIds: [], externalCampaignIds: [] },
      organic: null
    });
    expect(badUrl.success).toBe(false);
  });

  it('valida platformActorName solo cuando source es platform_audit', () => {
    const base = {
      occurredAt: NOW,
      createdAt: NOW,
      actorId: 'uid-1',
      actorName: 'Ana',
      ide: 'claude-code' as const,
      category: 'config' as const,
      summary: 'Se extendió fecha de fin.'
    };

    expect(
      ChangeSchema.safeParse({
        ...base,
        source: 'platform_audit',
        platformActorName: 'Operador Meta'
      }).success
    ).toBe(true);

    expect(
      ChangeSchema.safeParse({
        ...base,
        source: 'mcp_agent',
        platformActorName: 'Operador Meta'
      }).success
    ).toBe(false);
  });

  it('valida NextStepSchema', () => {
    expect(
      NextStepSchema.safeParse({
        dedupeKey: 'renovar-creatividades',
        title: 'Renovar creatividades de Instagram',
        priority: 'high',
        status: 'suggested',
        origin: 'ai_suggested',
        dueDate: '2026-12-30',
        createdBy: 'uid-1',
        createdAt: NOW,
        updatedAt: NOW
      }).success
    ).toBe(true);
  });
});

describe('MCP input schemas', () => {
  it('exige initiativeId o clientId+slug en get_initiative', () => {
    expect(GetInitiativeInputSchema.safeParse({}).success).toBe(false);
    expect(GetInitiativeInputSchema.safeParse({ initiativeId: 'cli__camp' }).success).toBe(true);
    expect(
      GetInitiativeInputSchema.safeParse({ clientId: 'cli', slug: 'camp' }).success
    ).toBe(true);
  });

  it('aplica defaults correctos en log_change y sync_next_steps', () => {
    const log = LogChangeInputSchema.parse({
      initiativeId: 'cli__camp',
      category: 'analysis',
      summary: 'Revisión semanal completada.'
    });
    expect(log.source).toBe('mcp_agent');
    expect(log.ide).toBe('other');

    const sync = SyncNextStepsInputSchema.parse({
      initiativeId: 'cli__camp',
      steps: [{ title: 'Subir nueva placa', priority: 'medium' }]
    });
    expect(sync.steps[0]?.origin).toBe('ai_suggested');
  });

  it('rechaza bloque organic al hacer upsert de iniciativa paid_media', () => {
    expect(
      UpsertInitiativeInputSchema.safeParse({
        clientId: 'cli',
        slug: 'camp',
        vertical: 'paid_media',
        title: 'Test',
        currentStateSummary: 'Resumen',
        organic: { channels: ['instagram'], period: '2026-12', contentPillars: [] }
      }).success
    ).toBe(false);
  });
});
