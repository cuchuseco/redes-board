import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { deleteApp, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, Timestamp, type Firestore } from 'firebase-admin/firestore';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createPersonalTokenForMember,
  hashToken,
  listPersonalTokensForMember,
  revokePersonalTokenForMember
} from '../src/auth/tokens.js';
import { handleMcpHttpRequest } from '../src/mcp/server.js';

const PROJECT_ID = 'demo-redes-board';
const EXPECTED_TOOLS = [
  'get_initiative',
  'list_clients',
  'list_initiatives',
  'log_change',
  'sync_next_steps',
  'update_next_step',
  'upsert_client',
  'upsert_initiative',
  'whoami'
];

function getEmulatorHost(): string {
  return process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
}

async function clearFirestoreEmulator(): Promise<void> {
  const host = getEmulatorHost();
  const res = await fetch(
    `http://${host}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`,
    { method: 'DELETE' }
  );
  if (!res.ok) {
    throw new Error(`No se pudo limpiar el emulador de Firestore: HTTP ${res.status}`);
  }
}

async function callJsonTool(
  client: Client,
  name: string,
  args: Record<string, unknown> = {}
): Promise<{ isError: boolean; data: Record<string, unknown> }> {
  const result = await client.callTool({ name, arguments: args });
  const content = result.content as Array<{ type: string; text?: string }>;
  const text = content[0]?.text ?? '{}';
  return {
    isError: Boolean(result.isError),
    data: JSON.parse(text) as Record<string, unknown>
  };
}

async function connectMcpClient(url: string, token: string): Promise<Client> {
  const client = new Client({ name: 'redes-board-test-client', version: '0.1.0' });
  const transport = new StreamableHTTPClientTransport(new URL(url), {
    requestInit: {
      headers: {
        Authorization: `Bearer ${token}`
      }
    }
  });
  await client.connect(transport);
  return client;
}

describe('redes-board-mcp integration (Firestore Emulator)', () => {
  let app: App;
  let db: Firestore;
  let server: Server;
  let mcpUrl: string;

  beforeAll(async () => {
    process.env.FIRESTORE_EMULATOR_HOST = getEmulatorHost();
    app = initializeApp({ projectId: PROJECT_ID }, 'mcp-integration-test');
    db = getFirestore(app);

    server = createServer((req, res) => {
      void handleMcpHttpRequest(db, req, res);
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as AddressInfo;
    mcpUrl = `http://127.0.0.1:${addr.port}/mcp`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    await deleteApp(app);
  });

  beforeEach(async () => {
    await clearFirestoreEmulator();
    const now = Timestamp.now();

    await Promise.all([
      db.collection('members').doc('admin-1').set({
        uid: 'admin-1',
        name: 'Admin Uno',
        email: 'admin@example.com',
        role: 'admin',
        active: true,
        createdAt: now,
        updatedAt: now
      }),
      db.collection('members').doc('paid-1').set({
        uid: 'paid-1',
        name: 'Ana Paid',
        email: 'ana@example.com',
        role: 'paid',
        active: true,
        createdAt: now,
        updatedAt: now
      }),
      db.collection('members').doc('organic-1').set({
        uid: 'organic-1',
        name: 'Luis Orgánico',
        email: 'luis@example.com',
        role: 'organic',
        active: true,
        createdAt: now,
        updatedAt: now
      }),
      db.collection('members').doc('inactive-1').set({
        uid: 'inactive-1',
        name: 'Ex Miembro',
        email: 'ex@example.com',
        role: 'organic',
        active: false,
        createdAt: now,
        updatedAt: now
      })
    ]);
  });

  it('gestiona ciclo de vida de PATs, bloquea accesos inválidos y revoca al instante', async () => {
    const created = (await createPersonalTokenForMember(db, 'paid-1', {
      label: 'Cursor notebook'
    })) as { token: string; tokenId: string; prefix: string };

    expect(created.token.startsWith('rb_')).toBe(true);
    expect(created.tokenId).toBe(hashToken(created.token));

    // Nunca guarda el token en claro en Firestore
    const stored = (await db.collection('api_tokens').doc(created.tokenId).get()).data();
    expect(stored?.tokenHash).toBe(created.tokenId);
    expect(JSON.stringify(stored)).not.toContain(created.token);

    // listMyTokens no expone el token en claro
    const list = (await listPersonalTokensForMember(db, 'paid-1')) as {
      tokens: Array<Record<string, unknown>>;
    };
    expect(list.tokens).toHaveLength(1);
    expect(JSON.stringify(list)).not.toContain(created.token);

    // GET -> 405
    const getRes = await fetch(mcpUrl, { method: 'GET' });
    expect(getRes.status).toBe(405);

    // Sin header o token inventado -> 401
    const noAuthRes = await fetch(mcpUrl, { method: 'POST', body: '{}' });
    expect(noAuthRes.status).toBe(401);

    const badTokenRes = await fetch(mcpUrl, {
      method: 'POST',
      headers: { Authorization: 'Bearer rb_inventado_no_existe_123456' },
      body: '{}'
    });
    expect(badTokenRes.status).toBe(401);

    // Token de miembro inactivo -> 401
    const inactiveHash = hashToken('rb_inactive_member_token_123456789');
    await db.collection('api_tokens').doc(inactiveHash).set({
      tokenHash: inactiveHash,
      ownerUid: 'inactive-1',
      label: 'Viejo',
      prefix: 'rb_inacti',
      createdAt: Timestamp.now(),
      revokedAt: null
    });
    const inactiveRes = await fetch(mcpUrl, {
      method: 'POST',
      headers: { Authorization: 'Bearer rb_inactive_member_token_123456789' },
      body: '{}'
    });
    expect(inactiveRes.status).toBe(401);

    // Token de otro miembro no puede ser revocado por no-admin
    const orgToken = (await createPersonalTokenForMember(db, 'organic-1', {
      label: 'Claude Org'
    })) as { tokenId: string };
    await expect(
      revokePersonalTokenForMember(
        db,
        { uid: 'paid-1', name: 'Ana Paid', email: 'ana@example.com', role: 'paid', active: true },
        orgToken.tokenId
      )
    ).rejects.toThrow(/permiso/i);

    // Admin sí puede revocar token ajeno
    const adminRevoke = (await revokePersonalTokenForMember(
      db,
      { uid: 'admin-1', name: 'Admin Uno', email: 'admin@example.com', role: 'admin', active: true },
      orgToken.tokenId
    )) as { revoked: boolean };
    expect(adminRevoke.revoked).toBe(true);

    // Dueña revoca su token y el siguiente request HTTP da 401 inmediatamente
    await revokePersonalTokenForMember(
      db,
      { uid: 'paid-1', name: 'Ana Paid', email: 'ana@example.com', role: 'paid', active: true },
      created.tokenId
    );
    const revokedRes = await fetch(mcpUrl, {
      method: 'POST',
      headers: { Authorization: `Bearer ${created.token}` },
      body: '{}'
    });
    expect(revokedRes.status).toBe(401);
  });

  it('expone exactamente las 9 tools por Streamable HTTP y valida whoami', async () => {
    const { token } = (await createPersonalTokenForMember(db, 'paid-1', {
      label: 'Antigravity Test'
    })) as { token: string };

    const client = await connectMcpClient(mcpUrl, token);
    try {
      const listed = await client.listTools();
      const names = listed.tools.map((t) => t.name).sort();
      expect(names).toEqual(EXPECTED_TOOLS);

      const who = await callJsonTool(client, 'whoami');
      expect(who.isError).toBe(false);
      expect(who.data).toEqual({
        uid: 'paid-1',
        name: 'Ana Paid',
        email: 'ana@example.com',
        role: 'paid',
        tokenLabel: 'Antigravity Test'
      });
    } finally {
      await client.close();
    }
  });

  it('gestiona clientes, iniciativas Paid/Orgánico, conflictos y filtro staleDays', async () => {
    const { token } = (await createPersonalTokenForMember(db, 'paid-1', {
      label: 'Cursor Paid'
    })) as { token: string };
    const client = await connectMcpClient(mcpUrl, token);

    try {
      // Fallo si cliente no existe
      const missingClient = await callJsonTool(client, 'upsert_initiative', {
        clientId: 'no-existe',
        slug: '2026-11-camp',
        vertical: 'paid_media',
        title: 'Campaña sin cliente',
        currentStateSummary: 'Test'
      });
      expect(missingClient.isError).toBe(true);
      expect((missingClient.data.error as { code: string }).code).toBe('NOT_FOUND');

      // Alta y actualización idempotente de cliente
      const c1 = await callJsonTool(client, 'upsert_client', {
        clientId: 'cliente-ejemplo',
        name: 'Cliente Ejemplo',
        hubClientId: 'hub-1'
      });
      expect(c1.isError).toBe(false);
      expect(c1.data.created).toBe(true);

      const c2 = await callJsonTool(client, 'upsert_client', {
        clientId: 'cliente-ejemplo',
        name: 'Cliente Ejemplo SRL'
      });
      expect(c2.data.created).toBe(false);

      const listCli = await callJsonTool(client, 'list_clients', { search: 'srl' });
      expect(listCli.data.clients).toHaveLength(1);

      // Alta de Paid Media y actualización idempotente
      const p1 = await callJsonTool(client, 'upsert_initiative', {
        clientId: 'cliente-ejemplo',
        slug: '2026-11-lanzamiento',
        vertical: 'paid_media',
        title: 'Lanzamiento Noviembre',
        status: 'active',
        health: 'attention',
        currentStateSummary: 'En marcha.',
        links: [
          { label: 'Plan', url: 'https://docs.google.com/spreadsheets/d/PLAN', kind: 'plan_sheet' }
        ],
        paid: {
          platforms: ['meta_ads'],
          budget: 200000,
          currency: 'ARS',
          startDate: '2026-11-01',
          endDate: '2026-11-30',
          adAccountIds: ['act_123'],
          externalCampaignIds: ['999']
        }
      });
      expect(p1.isError).toBe(false);
      expect(p1.data.created).toBe(true);

      const p2 = await callJsonTool(client, 'upsert_initiative', {
        clientId: 'cliente-ejemplo',
        slug: '2026-11-lanzamiento',
        vertical: 'paid_media',
        title: 'Lanzamiento Noviembre Extendido',
        currentStateSummary: 'Extensión confirmada.',
        links: [
          { label: 'Hub', url: 'https://hub.example.com/r/1', kind: 'hub_report' }
        ]
      });
      expect(p2.data.created).toBe(false);
      expect(((p2.data.initiative as { links: unknown[] }).links)).toHaveLength(2);

      // Conflicto si intenta cambiar vertical
      const conflict = await callJsonTool(client, 'upsert_initiative', {
        clientId: 'cliente-ejemplo',
        slug: '2026-11-lanzamiento',
        vertical: 'social_organic',
        title: 'Cambio prohibido',
        currentStateSummary: 'Error esperado'
      });
      expect(conflict.isError).toBe(true);
      expect((conflict.data.error as { code: string }).code).toBe('CONFLICT');

      // Alta de Orgánico para otro owner
      const org = await callJsonTool(client, 'upsert_initiative', {
        clientId: 'cliente-ejemplo',
        slug: 'org-2026-12',
        vertical: 'social_organic',
        title: 'Redes Orgánicas Diciembre',
        ownerId: 'organic-1',
        status: 'active',
        health: 'on_track',
        currentStateSummary: 'Grilla activa.',
        organic: {
          channels: ['instagram', 'linkedin'],
          period: '2026-12',
          gridSheetUrl: 'https://docs.google.com/spreadsheets/d/GRID',
          contentPillars: ['educativo']
        }
      });
      expect(org.isError).toBe(false);

      // Simular staleness (> 7 días sin cambios) en la iniciativa orgánica
      const tenDaysAgo = Timestamp.fromDate(new Date(Date.now() - 10 * 24 * 60 * 60 * 1000));
      await db
        .collection('initiatives')
        .doc('cliente-ejemplo__org-2026-12')
        .update({ lastChangeAt: tenDaysAgo });

      const mine = await callJsonTool(client, 'list_initiatives', { mine: true });
      expect(mine.data.totalReturned).toBe(1);

      const stale = await callJsonTool(client, 'list_initiatives', { staleDays: 7 });
      expect(stale.data.totalReturned).toBe(1); // paid es recién creada (usa createdAt); solo org tiene 10 días
      expect((stale.data.initiatives as Array<{ initiativeId: string }>)[0]?.initiativeId).toBe(
        'cliente-ejemplo__org-2026-12'
      );

      const onlyOrg = await callJsonTool(client, 'list_initiatives', {
        vertical: 'social_organic',
        staleDays: 7
      });
      expect(onlyOrg.data.totalReturned).toBe(1);
    } finally {
      await client.close();
    }
  });

  it('mantiene changes append-only, sincroniza next_steps sin reabrir cerrados y expone get_initiative', async () => {
    const { token } = (await createPersonalTokenForMember(db, 'paid-1', {
      label: 'Claude Code'
    })) as { token: string };
    const client = await connectMcpClient(mcpUrl, token);

    try {
      await callJsonTool(client, 'upsert_client', {
        clientId: 'cliente-ejemplo',
        name: 'Cliente Ejemplo'
      });
      await callJsonTool(client, 'upsert_initiative', {
        clientId: 'cliente-ejemplo',
        slug: '2026-12-test',
        vertical: 'paid_media',
        title: 'Campaña Test',
        status: 'active',
        currentStateSummary: 'Inicial.'
      });

      const initiativeId = 'cliente-ejemplo__2026-12-test';

      // Rechaza platformActorName si source != platform_audit
      const badAudit = await callJsonTool(client, 'log_change', {
        initiativeId,
        category: 'config',
        summary: 'No debería pasar',
        source: 'mcp_agent',
        platformActorName: 'Alguien'
      });
      expect(badAudit.isError).toBe(true);
      expect((badAudit.data.error as { code: string }).code).toBe('INVALID_ARGUMENT');

      // Cambio reciente + cambio histórico anterior (no debe pisar lastChange*)
      const recentAt = '2026-12-24T15:00:00Z';
      const olderAt = '2026-12-20T10:00:00Z';

      const ch1 = await callJsonTool(client, 'log_change', {
        initiativeId,
        category: 'config',
        summary: 'Se extendió fecha de fin en Meta Ads.',
        source: 'platform_audit',
        ide: 'claude-code',
        platformActorName: 'Operador Plataforma',
        occurredAt: recentAt
      });
      expect(ch1.isError).toBe(false);

      const ch2 = await callJsonTool(client, 'log_change', {
        initiativeId,
        category: 'brief',
        summary: 'Carga histórica del brief inicial.',
        source: 'mcp_agent',
        ide: 'claude-code',
        occurredAt: olderAt
      });
      expect(ch2.isError).toBe(false);

      // sync_next_steps inicial (2 pasos sugeridos por IA)
      const sync1 = await callJsonTool(client, 'sync_next_steps', {
        initiativeId,
        steps: [
          { title: 'Pausar anuncio A', priority: 'high' },
          { title: 'Revisar audiencia B', priority: 'medium' }
        ]
      });
      expect(sync1.isError).toBe(false);
      expect(sync1.data.created).toEqual(['pausar-anuncio-a', 'revisar-audiencia-b']);
      expect(sync1.data.openNextStepsCount).toBe(2);

      // update_next_step: marcar uno como done y otro como accepted
      const u1 = await callJsonTool(client, 'update_next_step', {
        initiativeId,
        stepId: 'pausar-anuncio-a',
        status: 'done'
      });
      expect(u1.isError).toBe(false);
      expect((u1.data.step as { completedBy: string }).completedBy).toBe('paid-1');
      expect(u1.data.openNextStepsCount).toBe(1);

      await callJsonTool(client, 'update_next_step', {
        initiativeId,
        stepId: 'revisar-audiencia-b',
        status: 'accepted'
      });

      // Re-sync con mismo título cerrado + actualización del abierto
      const sync2 = await callJsonTool(client, 'sync_next_steps', {
        initiativeId,
        steps: [
          { title: 'Pausar anuncio A', priority: 'low' },
          { title: 'Revisar audiencia B', priority: 'high', rationale: 'Subió CPA.' }
        ]
      });
      expect(sync2.data.skippedClosed).toEqual(['pausar-anuncio-a']);
      expect(sync2.data.updated).toEqual(['revisar-audiencia-b']);
      expect(sync2.data.openNextStepsCount).toBe(1);

      // get_initiative por clientId+slug: solo pasos abiertos por defecto
      const detailOpen = await callJsonTool(client, 'get_initiative', {
        clientId: 'cliente-ejemplo',
        slug: '2026-12-test'
      });
      expect(detailOpen.isError).toBe(false);
      const initDoc = detailOpen.data.initiative as Record<string, unknown>;
      expect(initDoc.lastChangeSummary).toBe('Se extendió fecha de fin en Meta Ads.');
      expect(initDoc.lastChangeById).toBe('paid-1');
      expect(initDoc.openNextStepsCount).toBe(1);
      expect(initDoc.suggestedNextStepsCount).toBe(0);
      expect(initDoc.highPriorityStepsCount).toBe(1);
      expect(detailOpen.data.changes).toHaveLength(2);
      expect((detailOpen.data.changes as Array<{ summary: string }>)[0]?.summary).toBe(
        'Se extendió fecha de fin en Meta Ads.'
      );
      expect(detailOpen.data.nextSteps).toHaveLength(1);

      // includeClosedSteps: true devuelve los 2
      const detailAll = await callJsonTool(client, 'get_initiative', {
        initiativeId,
        includeClosedSteps: true
      });
      expect(detailAll.data.nextSteps).toHaveLength(2);
    } finally {
      await client.close();
    }
  });
});
