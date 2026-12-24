import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Firestore } from 'firebase-admin/firestore';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import {
  ChangeCategorySchema,
  InitiativeHealthSchema,
  InitiativeStatusSchema,
  LinkItemSchema,
  McpChangeSourceSchema,
  McpClientIdeSchema,
  NextStepOriginSchema,
  NextStepPrioritySchema,
  NextStepStatusSchema,
  OrganicMetaSchema,
  PaidMetaSchema,
  SlugSchema,
  VerticalSchema
} from '@redes-board/shared';
import { authenticateBearerHeader, type MemberContext } from '../auth/tokens.js';
import { errToolResult, okToolResult, toToolErrorPayload } from '../errors.js';
import {
  getInitiative,
  listClients,
  listInitiatives,
  logChange,
  syncNextSteps,
  updateNextStep,
  upsertClient,
  upsertInitiative,
  whoami
} from '../services/boardService.js';

export function createRedesBoardMcpServer(db: Firestore, actor: MemberContext): McpServer {
  const server = new McpServer({
    name: 'redes-board-mcp',
    version: '0.1.0'
  });

  // 1. whoami
  server.tool(
    'whoami',
    'Valida el token PAT conectado y devuelve la identidad verificada del miembro.',
    {},
    async () => {
      try {
        return okToolResult(whoami(actor));
      } catch (err) {
        return errToolResult(err);
      }
    }
  );

  // 2. list_clients
  server.tool(
    'list_clients',
    'Lista los clientes registrados en el tablero, con búsqueda opcional por ID o nombre.',
    {
      search: z.string().max(80).optional()
    },
    async (args) => {
      try {
        return okToolResult(await listClients(db, args));
      } catch (err) {
        return errToolResult(err);
      }
    }
  );

  // 3. upsert_client
  server.tool(
    'upsert_client',
    'Crea o actualiza un cliente por clientId (slug). Idempotente.',
    {
      clientId: SlugSchema,
      name: z.string().min(1).max(80),
      hubClientId: z.string().max(120).nullable().optional(),
      driveUrl: z.string().max(2048).nullable().optional(),
      notes: z.string().max(1000).nullable().optional()
    },
    async (args) => {
      try {
        return okToolResult(await upsertClient(db, actor, args));
      } catch (err) {
        return errToolResult(err);
      }
    }
  );

  // 4. list_initiatives
  server.tool(
    'list_initiatives',
    'Lista iniciativas (propias o del equipo) filtrando por cliente, vertical, estado, salud o días sin movimiento.',
    {
      mine: z.boolean().optional(),
      ownerId: z.string().min(1).max(128).optional(),
      clientId: SlugSchema.optional(),
      vertical: VerticalSchema.optional(),
      status: InitiativeStatusSchema.optional(),
      health: InitiativeHealthSchema.optional(),
      staleDays: z.number().int().min(1).max(365).optional(),
      limit: z.number().int().min(1).max(100).optional()
    },
    async (args) => {
      try {
        return okToolResult(await listInitiatives(db, actor, args));
      } catch (err) {
        return errToolResult(err);
      }
    }
  );

  // 5. get_initiative
  server.tool(
    'get_initiative',
    'Obtiene el detalle de una iniciativa con cambios recientes y próximos pasos (por initiativeId o clientId+slug).',
    {
      initiativeId: z.string().min(3).max(162).optional(),
      clientId: SlugSchema.optional(),
      slug: SlugSchema.optional(),
      changesLimit: z.number().int().min(1).max(50).optional(),
      includeClosedSteps: z.boolean().optional()
    },
    async (args) => {
      try {
        return okToolResult(await getInitiative(db, args));
      } catch (err) {
        return errToolResult(err);
      }
    }
  );

  // 6. upsert_initiative
  server.tool(
    'upsert_initiative',
    'Crea o actualiza la ficha principal de una iniciativa sin pisar changes ni next_steps. No permite cambiar vertical.',
    {
      clientId: SlugSchema,
      slug: SlugSchema,
      vertical: VerticalSchema,
      title: z.string().min(1).max(120),
      ownerId: z.string().min(1).max(128).optional(),
      collaboratorIds: z.array(z.string().min(1).max(128)).max(30).optional(),
      status: InitiativeStatusSchema.optional(),
      health: InitiativeHealthSchema.optional(),
      currentStateSummary: z.string().max(2000),
      links: z.array(LinkItemSchema).max(30).optional(),
      paid: PaidMetaSchema.nullable().optional(),
      organic: OrganicMetaSchema.nullable().optional()
    },
    async (args) => {
      try {
        return okToolResult(await upsertInitiative(db, actor, args));
      } catch (err) {
        return errToolResult(err);
      }
    }
  );

  // 7. log_change
  server.tool(
    'log_change',
    'Registra una entrada inmutable (append-only) en la bitácora de cambios con autor verificado.',
    {
      initiativeId: z.string().min(3).max(162),
      category: ChangeCategorySchema,
      summary: z.string().min(1).max(240),
      details: z.string().max(4000).nullable().optional(),
      source: McpChangeSourceSchema.optional(),
      ide: McpClientIdeSchema.optional(),
      platformActorName: z.string().min(1).max(120).nullable().optional(),
      occurredAt: z.string().optional()
    },
    async (args) => {
      try {
        return okToolResult(await logChange(db, actor, args));
      } catch (err) {
        return errToolResult(err);
      }
    }
  );

  // 8. sync_next_steps
  server.tool(
    'sync_next_steps',
    'Sincroniza próximos pasos sugeridos por dedupeKey sin reabrir ni modificar pasos en done o dismissed.',
    {
      initiativeId: z.string().min(3).max(162),
      steps: z
        .array(
          z.object({
            dedupeKey: SlugSchema.optional(),
            title: z.string().min(1).max(200),
            rationale: z.string().max(1000).nullable().optional(),
            priority: NextStepPrioritySchema,
            origin: NextStepOriginSchema.optional(),
            assigneeId: z.string().min(1).max(128).nullable().optional(),
            dueDate: z.string().nullable().optional()
          })
        )
        .min(1)
        .max(20)
    },
    async (args) => {
      try {
        return okToolResult(await syncNextSteps(db, actor, args));
      } catch (err) {
        return errToolResult(err);
      }
    }
  );

  // 9. update_next_step
  server.tool(
    'update_next_step',
    'Actualiza estado, prioridad, responsable o fecha objetivo de un próximo paso existente.',
    {
      initiativeId: z.string().min(3).max(162),
      stepId: SlugSchema,
      status: NextStepStatusSchema.optional(),
      priority: NextStepPrioritySchema.optional(),
      assigneeId: z.string().min(1).max(128).nullable().optional(),
      dueDate: z.string().nullable().optional()
    },
    async (args) => {
      try {
        return okToolResult(await updateNextStep(db, actor, args));
      } catch (err) {
        return errToolResult(err);
      }
    }
  );

  return server;
}

function sendJson(res: ServerResponse, statusCode: number, body: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

export async function handleMcpHttpRequest(
  db: Firestore,
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
): Promise<void> {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, {
      error: {
        code: 'INVALID_ARGUMENT',
        message: 'Solo se acepta POST en /mcp (Streamable HTTP stateless).'
      }
    });
    return;
  }

  let actor: MemberContext;
  try {
    actor = await authenticateBearerHeader(db, req.headers.authorization);
  } catch (err) {
    sendJson(res, 401, toToolErrorPayload(err));
    return;
  }

  const server = createRedesBoardMcpServer(db, actor);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined
  });

  res.on('close', () => {
    void transport.close();
    void server.close();
  });

  try {
    await server.connect(transport);
    if (req.body !== undefined) {
      await transport.handleRequest(req, res, req.body);
    } else {
      await transport.handleRequest(req, res);
    }
  } catch (err) {
    if (!res.headersSent) {
      sendJson(res, 500, toToolErrorPayload(err));
    }
  }
}
