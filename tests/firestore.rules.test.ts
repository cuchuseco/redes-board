import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment
} from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, setDoc, Timestamp, updateDoc } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const PROJECT_ID = 'demo-redes-board';
const RULES_PATH = resolve(process.cwd(), 'firestore.rules');
const SAMPLE_TOKEN_HASH = 'a'.repeat(64);
const SAMPLE_INITIATIVE_ID = 'cliente-ejemplo__2026-11-lanzamiento';
const SAMPLE_STEP_ID = 'pausar-creatividad-a';

function parseEmulatorHost(): { host: string; port: number } {
  const raw = process.env.FIRESTORE_EMULATOR_HOST;
  if (!raw) {
    return { host: '127.0.0.1', port: 8080 };
  }
  const [host, portStr] = raw.split(':');
  return { host: host || '127.0.0.1', port: Number(portStr) || 8080 };
}

function buildInitiativeDoc(overrides: Record<string, unknown> = {}) {
  const now = Timestamp.now();
  return {
    initiativeId: SAMPLE_INITIATIVE_ID,
    clientId: 'cliente-ejemplo',
    slug: '2026-11-lanzamiento',
    vertical: 'paid_media',
    title: 'Lanzamiento Curso Noviembre',
    ownerId: 'paid-1',
    collaboratorIds: [],
    status: 'active',
    health: 'on_track',
    currentStateSummary: 'En marcha.',
    links: [
      {
        label: 'Plan',
        url: 'https://docs.google.com/spreadsheets/d/EXAMPLE',
        kind: 'plan_sheet'
      }
    ],
    paid: {
      platforms: ['meta_ads'],
      budget: 200000,
      currency: 'ARS',
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      adAccountIds: ['act_000000000'],
      externalCampaignIds: ['120000000000']
    },
    organic: null,
    lastChangeAt: now,
    lastChangeById: 'paid-1',
    lastChangeByName: 'Ana Paid',
    lastChangeSummary: 'Alta inicial',
    openNextStepsCount: 1,
    suggestedNextStepsCount: 1,
    highPriorityStepsCount: 0,
    createdAt: now,
    updatedAt: now,
    ...overrides
  };
}

describe('Firestore Security Rules (DOC-REF-024)', () => {
  let testEnv: RulesTestEnvironment;

  beforeAll(async () => {
    const { host, port } = parseEmulatorHost();
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        host,
        port,
        rules: readFileSync(RULES_PATH, 'utf8')
      }
    });
  });

  afterAll(async () => {
    await testEnv.cleanup();
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
    const now = Timestamp.now();

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'members', 'admin-1'), {
        uid: 'admin-1',
        name: 'Admin Uno',
        email: 'admin@example.com',
        role: 'admin',
        active: true,
        createdAt: now,
        updatedAt: now
      });
      await setDoc(doc(db, 'members', 'paid-1'), {
        uid: 'paid-1',
        name: 'Ana Paid',
        email: 'ana@example.com',
        role: 'paid',
        active: true,
        createdAt: now,
        updatedAt: now
      });
      await setDoc(doc(db, 'members', 'inactive-1'), {
        uid: 'inactive-1',
        name: 'Ex Miembro',
        email: 'ex@example.com',
        role: 'organic',
        active: false,
        createdAt: now,
        updatedAt: now
      });
      await setDoc(doc(db, 'api_tokens', SAMPLE_TOKEN_HASH), {
        tokenHash: SAMPLE_TOKEN_HASH,
        ownerUid: 'paid-1',
        label: 'Cursor',
        prefix: 'rb_test',
        createdAt: now,
        revokedAt: null
      });
      await setDoc(doc(db, 'clients', 'cliente-ejemplo'), {
        clientId: 'cliente-ejemplo',
        name: 'Cliente Ejemplo',
        createdBy: 'admin-1',
        createdAt: now,
        updatedAt: now
      });
      await setDoc(doc(db, 'initiatives', SAMPLE_INITIATIVE_ID), buildInitiativeDoc({ createdAt: now, updatedAt: now, lastChangeAt: now }));
      await setDoc(doc(db, 'initiatives', SAMPLE_INITIATIVE_ID, 'changes', 'chg-1'), {
        occurredAt: now,
        createdAt: now,
        actorId: 'paid-1',
        actorName: 'Ana Paid',
        platformActorName: null,
        source: 'web_ui',
        ide: 'web',
        category: 'brief',
        summary: 'Alta inicial de campaña.',
        details: null
      });
      await setDoc(doc(db, 'initiatives', SAMPLE_INITIATIVE_ID, 'next_steps', SAMPLE_STEP_ID), {
        dedupeKey: SAMPLE_STEP_ID,
        title: 'Pausar creatividad A',
        rationale: 'CTR en baja.',
        priority: 'high',
        status: 'suggested',
        origin: 'ai_suggested',
        assigneeId: 'paid-1',
        dueDate: '2026-12-30',
        createdBy: 'paid-1',
        createdAt: now,
        updatedAt: now,
        completedBy: null,
        completedAt: null
      });
    });
  });

  it('deniega todo a usuarios no autenticados, externos o inactivos', async () => {
    const anonDb = testEnv.unauthenticatedContext().firestore();
    const outsiderDb = testEnv.authenticatedContext('outsider-1').firestore();
    const inactiveDb = testEnv.authenticatedContext('inactive-1').firestore();

    for (const db of [anonDb, outsiderDb, inactiveDb]) {
      await assertFails(getDoc(doc(db, 'clients', 'cliente-ejemplo')));
      await assertFails(getDoc(doc(db, 'initiatives', SAMPLE_INITIATIVE_ID)));
      await assertFails(getDoc(doc(db, 'members', 'paid-1')));
    }
  });

  it('bloquea por completo api_tokens incluso para admin', async () => {
    const adminDb = testEnv.authenticatedContext('admin-1').firestore();
    const paidDb = testEnv.authenticatedContext('paid-1').firestore();

    for (const db of [adminDb, paidDb]) {
      await assertFails(getDoc(doc(db, 'api_tokens', SAMPLE_TOKEN_HASH)));
      await assertFails(
        setDoc(doc(db, 'api_tokens', 'b'.repeat(64)), {
          tokenHash: 'b'.repeat(64),
          ownerUid: 'admin-1',
          label: 'Hack',
          prefix: 'rb_hack',
          createdAt: Timestamp.now()
        })
      );
      await assertFails(updateDoc(doc(db, 'api_tokens', SAMPLE_TOKEN_HASH), { revokedAt: Timestamp.now() }));
      await assertFails(deleteDoc(doc(db, 'api_tokens', SAMPLE_TOKEN_HASH)));
    }
  });

  it('aplica permisos de members (lectura equipo, mutación solo admin, sin borrado)', async () => {
    const adminDb = testEnv.authenticatedContext('admin-1').firestore();
    const paidDb = testEnv.authenticatedContext('paid-1').firestore();
    const now = Timestamp.now();

    await assertSucceeds(getDoc(doc(paidDb, 'members', 'admin-1')));
    await assertFails(
      setDoc(doc(paidDb, 'members', 'new-1'), {
        uid: 'new-1',
        name: 'Nuevo',
        email: 'nuevo@example.com',
        role: 'organic',
        active: true,
        createdAt: now,
        updatedAt: now
      })
    );

    await assertSucceeds(
      setDoc(doc(adminDb, 'members', 'new-1'), {
        uid: 'new-1',
        name: 'Nuevo',
        email: 'nuevo@example.com',
        role: 'organic',
        active: true,
        createdAt: now,
        updatedAt: now
      })
    );
    await assertSucceeds(
      updateDoc(doc(adminDb, 'members', 'new-1'), { active: false, updatedAt: Timestamp.now() })
    );
    await assertFails(deleteDoc(doc(adminDb, 'members', 'new-1')));
  });

  it('aplica permisos de clients (sin suplantar createdBy, borrado solo admin)', async () => {
    const adminDb = testEnv.authenticatedContext('admin-1').firestore();
    const paidDb = testEnv.authenticatedContext('paid-1').firestore();
    const now = Timestamp.now();

    await assertSucceeds(getDoc(doc(paidDb, 'clients', 'cliente-ejemplo')));
    await assertFails(
      setDoc(doc(paidDb, 'clients', 'nuevo-cli'), {
        clientId: 'nuevo-cli',
        name: 'Nuevo Cliente',
        createdBy: 'admin-1',
        createdAt: now,
        updatedAt: now
      })
    );
    await assertSucceeds(
      setDoc(doc(paidDb, 'clients', 'nuevo-cli'), {
        clientId: 'nuevo-cli',
        name: 'Nuevo Cliente',
        createdBy: 'paid-1',
        createdAt: now,
        updatedAt: now
      })
    );
    await assertSucceeds(
      updateDoc(doc(paidDb, 'clients', 'nuevo-cli'), { name: 'Nuevo Cliente Editado', updatedAt: Timestamp.now() })
    );
    await assertFails(deleteDoc(doc(paidDb, 'clients', 'nuevo-cli')));
    await assertSucceeds(deleteDoc(doc(adminDb, 'clients', 'nuevo-cli')));
  });

  it('valida invariantes de initiatives (vertical inmutable, bloques coherentes, ID)', async () => {
    const adminDb = testEnv.authenticatedContext('admin-1').firestore();
    const paidDb = testEnv.authenticatedContext('paid-1').firestore();
    const now = Timestamp.now();

    // Crear iniciativa orgánica válida
    await assertSucceeds(
      setDoc(
        doc(paidDb, 'initiatives', 'cliente-ejemplo__org-2026-12'),
        buildInitiativeDoc({
          initiativeId: 'cliente-ejemplo__org-2026-12',
          slug: 'org-2026-12',
          vertical: 'social_organic',
          paid: null,
          organic: {
            channels: ['instagram'],
            period: '2026-12',
            gridSheetUrl: 'https://docs.google.com/spreadsheets/d/GRID',
            contentPillars: ['educativo']
          },
          createdAt: now,
          updatedAt: now,
          lastChangeAt: now
        })
      )
    );

    // Rechaza ID inconsistente
    await assertFails(
      setDoc(doc(paidDb, 'initiatives', 'otro__mal-id'), buildInitiativeDoc({ initiativeId: 'otro__mal-id' }))
    );

    // Rechaza mezcla de paid y organic
    await assertFails(
      setDoc(
        doc(paidDb, 'initiatives', 'cliente-ejemplo__mixta'),
        buildInitiativeDoc({
          initiativeId: 'cliente-ejemplo__mixta',
          slug: 'mixta',
          organic: { channels: ['instagram'], period: '2026-12', contentPillars: [] }
        })
      )
    );

    // Permite actualizar campos operativos, pero no cambiar vertical
    await assertSucceeds(
      updateDoc(doc(paidDb, 'initiatives', SAMPLE_INITIATIVE_ID), {
        health: 'attention',
        currentStateSummary: 'Revisando creatividades.',
        updatedAt: Timestamp.now()
      })
    );
    await assertFails(
      updateDoc(doc(paidDb, 'initiatives', SAMPLE_INITIATIVE_ID), {
        vertical: 'social_organic',
        paid: null,
        organic: { channels: ['instagram'], period: '2026-12', contentPillars: [] },
        updatedAt: Timestamp.now()
      })
    );

    await assertFails(deleteDoc(doc(paidDb, 'initiatives', SAMPLE_INITIATIVE_ID)));
    await assertSucceeds(deleteDoc(doc(adminDb, 'initiatives', SAMPLE_INITIATIVE_ID)));
  });

  it('mantiene changes estrictamente append-only y sin suplantación de actor', async () => {
    const adminDb = testEnv.authenticatedContext('admin-1').firestore();
    const paidDb = testEnv.authenticatedContext('paid-1').firestore();
    const now = Timestamp.now();

    // Crear válido desde web
    await assertSucceeds(
      setDoc(doc(paidDb, 'initiatives', SAMPLE_INITIATIVE_ID, 'changes', 'chg-2'), {
        occurredAt: now,
        createdAt: now,
        actorId: 'paid-1',
        actorName: 'Ana Paid',
        platformActorName: null,
        source: 'web_ui',
        ide: 'web',
        category: 'decision',
        summary: 'Se acordó pausar el conjunto B.'
      })
    );

    // Falla si suplanta actorId
    await assertFails(
      setDoc(doc(paidDb, 'initiatives', SAMPLE_INITIATIVE_ID, 'changes', 'chg-spoof'), {
        occurredAt: now,
        createdAt: now,
        actorId: 'admin-1',
        actorName: 'Admin Uno',
        source: 'web_ui',
        ide: 'web',
        category: 'decision',
        summary: 'Intento de suplantación.'
      })
    );

    // Falla si envía source mcp_agent desde cliente web
    await assertFails(
      setDoc(doc(paidDb, 'initiatives', SAMPLE_INITIATIVE_ID, 'changes', 'chg-mcp'), {
        occurredAt: now,
        createdAt: now,
        actorId: 'paid-1',
        actorName: 'Ana Paid',
        source: 'mcp_agent',
        ide: 'cursor',
        category: 'analysis',
        summary: 'Intento de spoof de source.'
      })
    );

    // Append-only: ni admin puede editar ni borrar
    await assertFails(
      updateDoc(doc(adminDb, 'initiatives', SAMPLE_INITIATIVE_ID, 'changes', 'chg-1'), {
        summary: 'Editado'
      })
    );
    await assertFails(deleteDoc(doc(adminDb, 'initiatives', SAMPLE_INITIATIVE_ID, 'changes', 'chg-1')));
  });

  it('valida next_steps y restringe borrado a admin', async () => {
    const adminDb = testEnv.authenticatedContext('admin-1').firestore();
    const paidDb = testEnv.authenticatedContext('paid-1').firestore();
    const now = Timestamp.now();

    await assertSucceeds(
      setDoc(doc(paidDb, 'initiatives', SAMPLE_INITIATIVE_ID, 'next_steps', 'subir-creatividad-b'), {
        dedupeKey: 'subir-creatividad-b',
        title: 'Subir creatividad B',
        rationale: null,
        priority: 'medium',
        status: 'accepted',
        origin: 'human',
        assigneeId: 'paid-1',
        dueDate: '2026-12-29',
        createdBy: 'paid-1',
        createdAt: now,
        updatedAt: now
      })
    );

    // Rechaza status inválido
    await assertFails(
      updateDoc(doc(paidDb, 'initiatives', SAMPLE_INITIATIVE_ID, 'next_steps', SAMPLE_STEP_ID), {
        status: 'invalid',
        updatedAt: Timestamp.now()
      })
    );

    // Permite marcar como done
    await assertSucceeds(
      updateDoc(doc(paidDb, 'initiatives', SAMPLE_INITIATIVE_ID, 'next_steps', SAMPLE_STEP_ID), {
        status: 'done',
        completedBy: 'paid-1',
        completedAt: Timestamp.now(),
        updatedAt: Timestamp.now()
      })
    );

    await assertFails(deleteDoc(doc(paidDb, 'initiatives', SAMPLE_INITIATIVE_ID, 'next_steps', SAMPLE_STEP_ID)));
    await assertSucceeds(deleteDoc(doc(adminDb, 'initiatives', SAMPLE_INITIATIVE_ID, 'next_steps', SAMPLE_STEP_ID)));
  });
});
