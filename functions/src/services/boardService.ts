import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import {
  buildInitiativeId,
  deriveDedupeKey,
  GetInitiativeInputSchema,
  isInitiativeStale,
  ListClientsInputSchema,
  ListInitiativesInputSchema,
  LogChangeInputSchema,
  SyncNextStepsInputSchema,
  UpdateNextStepInputSchema,
  UpsertClientInputSchema,
  UpsertInitiativeInputSchema,
  type LinkItem,
  type NextStepStatus
} from '@redes-board/shared';
import type { MemberContext } from '../auth/tokens.js';
import { McpToolError } from '../errors.js';

interface NextStepCounters {
  openNextStepsCount: number;
  suggestedNextStepsCount: number;
  highPriorityStepsCount: number;
}

function isOpenStepStatus(status: NextStepStatus): boolean {
  return status === 'suggested' || status === 'accepted';
}

function computeNextStepCounters(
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

function mergeLinksByUrl(existing: LinkItem[], incoming: LinkItem[]): LinkItem[] {
  const map = new Map<string, LinkItem>();
  for (const link of existing) {
    map.set(link.url, link);
  }
  for (const link of incoming) {
    map.set(link.url, link);
  }
  return Array.from(map.values());
}

function toTimestampMs(val: unknown): number {
  if (val instanceof Timestamp) {
    return val.toMillis();
  }
  if (val instanceof Date) {
    return val.getTime();
  }
  if (typeof val === 'string') {
    const parsed = new Date(val).getTime();
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

// ===============================================================
// 1. whoami
// ===============================================================

export function whoami(actor: MemberContext) {
  return {
    uid: actor.uid,
    name: actor.name,
    email: actor.email,
    role: actor.role,
    tokenLabel: actor.tokenLabel
  };
}

// ===============================================================
// 2. list_clients
// ===============================================================

export async function listClients(db: Firestore, rawInput: unknown) {
  const input = ListClientsInputSchema.parse(rawInput ?? {});
  const snap = await db.collection('clients').orderBy('name', 'asc').get();
  const term = input.search?.trim().toLowerCase();

  const clients = snap.docs
    .map((d) => d.data())
    .filter((client) => {
      if (!term) {
        return true;
      }
      const id = String(client.clientId ?? '').toLowerCase();
      const name = String(client.name ?? '').toLowerCase();
      return id.includes(term) || name.includes(term);
    })
    .map((client) => ({
      clientId: client.clientId,
      name: client.name,
      hubClientId: client.hubClientId ?? null,
      driveUrl: client.driveUrl ?? null,
      notes: client.notes ?? null
    }));

  return { clients };
}

// ===============================================================
// 3. upsert_client
// ===============================================================

export async function upsertClient(db: Firestore, actor: MemberContext, rawInput: unknown) {
  const input = UpsertClientInputSchema.parse(rawInput);
  const ref = db.collection('clients').doc(input.clientId);
  const now = Timestamp.now();

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const created = !snap.exists;
    const prev = snap.data();

    const docData = {
      clientId: input.clientId,
      name: input.name,
      hubClientId: input.hubClientId !== undefined ? input.hubClientId : (prev?.hubClientId ?? null),
      driveUrl: input.driveUrl !== undefined ? input.driveUrl : (prev?.driveUrl ?? null),
      notes: input.notes !== undefined ? input.notes : (prev?.notes ?? null),
      createdBy: created ? actor.uid : (prev?.createdBy ?? actor.uid),
      createdAt: created ? now : (prev?.createdAt ?? now),
      updatedAt: now
    };

    tx.set(ref, docData);
    return { client: docData, created };
  });
}

// ===============================================================
// 4. list_initiatives
// ===============================================================

export async function listInitiatives(db: Firestore, actor: MemberContext, rawInput: unknown) {
  const input = ListInitiativesInputSchema.parse(rawInput ?? {});
  const snap = await db.collection('initiatives').orderBy('updatedAt', 'desc').get();
  const now = new Date();

  const filtered = snap.docs
    .map((d) => d.data())
    .filter((item) => {
      if (input.mine) {
        const collabs = Array.isArray(item.collaboratorIds) ? item.collaboratorIds : [];
        if (item.ownerId !== actor.uid && !collabs.includes(actor.uid)) {
          return false;
        }
      }
      if (input.ownerId && item.ownerId !== input.ownerId) {
        return false;
      }
      if (input.clientId && item.clientId !== input.clientId) {
        return false;
      }
      if (input.vertical && item.vertical !== input.vertical) {
        return false;
      }
      if (input.status && item.status !== input.status) {
        return false;
      }
      if (input.health && item.health !== input.health) {
        return false;
      }
      if (input.staleDays !== undefined) {
        const stale = isInitiativeStale(
          {
            status: item.status,
            lastChangeAt: item.lastChangeAt ?? null,
            createdAt: item.createdAt ?? null
          },
          now,
          input.staleDays
        );
        if (!stale) {
          return false;
        }
      }
      return true;
    })
    .slice(0, input.limit);

  return {
    initiatives: filtered,
    totalReturned: filtered.length
  };
}

// ===============================================================
// 5. get_initiative
// ===============================================================

export async function getInitiative(db: Firestore, rawInput: unknown) {
  const input = GetInitiativeInputSchema.parse(rawInput);
  const initiativeId =
    input.initiativeId ?? buildInitiativeId(input.clientId!, input.slug!);

  const ref = db.collection('initiatives').doc(initiativeId);
  const snap = await ref.get();
  if (!snap.exists) {
    throw new McpToolError('NOT_FOUND', `Iniciativa "${initiativeId}" no encontrada.`);
  }

  const [changesSnap, stepsSnap] = await Promise.all([
    ref.collection('changes').orderBy('occurredAt', 'desc').limit(input.changesLimit).get(),
    ref.collection('next_steps').get()
  ]);

  const changes = changesSnap.docs.map((d) => ({
    changeId: d.id,
    ...d.data()
  }));

  const nextSteps = stepsSnap.docs
    .map((d): Record<string, unknown> => ({
      stepId: d.id,
      ...(d.data() as Record<string, unknown>)
    }))
    .filter((step) => {
      if (input.includeClosedSteps) {
        return true;
      }
      return isOpenStepStatus(step.status as NextStepStatus);
    })
    .sort((a, b) => toTimestampMs(b.updatedAt) - toTimestampMs(a.updatedAt));

  return {
    initiative: snap.data(),
    changes,
    nextSteps
  };
}

// ===============================================================
// 6. upsert_initiative
// ===============================================================

export async function upsertInitiative(db: Firestore, actor: MemberContext, rawInput: unknown) {
  const input = UpsertInitiativeInputSchema.parse(rawInput);
  const clientRef = db.collection('clients').doc(input.clientId);
  const initiativeId = buildInitiativeId(input.clientId, input.slug);
  const initRef = db.collection('initiatives').doc(initiativeId);
  const now = Timestamp.now();

  return db.runTransaction(async (tx) => {
    const [clientSnap, initSnap] = await Promise.all([tx.get(clientRef), tx.get(initRef)]);
    if (!clientSnap.exists) {
      throw new McpToolError(
        'NOT_FOUND',
        `El cliente "${input.clientId}" no existe. Crealo primero con upsert_client.`
      );
    }

    const created = !initSnap.exists;
    const prev = initSnap.data();

    if (!created && prev?.vertical && prev.vertical !== input.vertical) {
      throw new McpToolError(
        'CONFLICT',
        `No se puede cambiar vertical de "${prev.vertical}" a "${input.vertical}" en "${initiativeId}".`
      );
    }

    const existingLinks: LinkItem[] = Array.isArray(prev?.links) ? (prev.links as LinkItem[]) : [];
    const links =
      input.links !== undefined ? mergeLinksByUrl(existingLinks, input.links) : existingLinks;

    let paid: Record<string, unknown> | null = null;
    let organic: Record<string, unknown> | null = null;

    if (input.vertical === 'paid_media') {
      const basePaid = (prev?.paid as Record<string, unknown> | null | undefined) ?? {
        platforms: [],
        budget: null,
        currency: null,
        startDate: null,
        endDate: null,
        objective: null,
        kpiTarget: null,
        adAccountIds: [],
        externalCampaignIds: [],
        auditSummary: null
      };
      paid = input.paid ? { ...basePaid, ...input.paid } : basePaid;
      organic = null;
    } else {
      const defaultPeriod = `${now.toDate().getUTCFullYear()}-${String(now.toDate().getUTCMonth() + 1).padStart(2, '0')}`;
      const baseOrganic = (prev?.organic as Record<string, unknown> | null | undefined) ?? {
        channels: [],
        period: defaultPeriod,
        gridSheetUrl: null,
        gridSheetId: null,
        contentPillars: [],
        cadence: null,
        pendingApprovalsCount: null
      };
      organic = input.organic ? { ...baseOrganic, ...input.organic } : baseOrganic;
      paid = null;
    }

    const docData = {
      initiativeId,
      clientId: input.clientId,
      slug: input.slug,
      vertical: input.vertical,
      title: input.title,
      ownerId: input.ownerId ?? (created ? actor.uid : (prev?.ownerId ?? actor.uid)),
      collaboratorIds:
        input.collaboratorIds ?? (created ? [] : (prev?.collaboratorIds ?? [])),
      status: input.status ?? (created ? 'briefing' : (prev?.status ?? 'briefing')),
      health: input.health ?? (created ? 'on_track' : (prev?.health ?? 'on_track')),
      currentStateSummary: input.currentStateSummary,
      links,
      paid,
      organic,
      lastChangeAt: created ? null : (prev?.lastChangeAt ?? null),
      lastChangeById: created ? null : (prev?.lastChangeById ?? null),
      lastChangeByName: created ? null : (prev?.lastChangeByName ?? null),
      lastChangeSummary: created ? null : (prev?.lastChangeSummary ?? null),
      openNextStepsCount: created ? 0 : Number(prev?.openNextStepsCount ?? 0),
      suggestedNextStepsCount: created ? 0 : Number(prev?.suggestedNextStepsCount ?? 0),
      highPriorityStepsCount: created ? 0 : Number(prev?.highPriorityStepsCount ?? 0),
      createdAt: created ? now : (prev?.createdAt ?? now),
      updatedAt: now
    };

    tx.set(initRef, docData);
    return { initiative: docData, created };
  });
}

// ===============================================================
// 7. log_change (append-only)
// ===============================================================

export async function logChange(db: Firestore, actor: MemberContext, rawInput: unknown) {
  const input = LogChangeInputSchema.parse(rawInput);
  const initRef = db.collection('initiatives').doc(input.initiativeId);
  const changeRef = initRef.collection('changes').doc();
  const now = Timestamp.now();
  const occurredAt = input.occurredAt ? Timestamp.fromDate(new Date(input.occurredAt)) : now;

  return db.runTransaction(async (tx) => {
    const initSnap = await tx.get(initRef);
    if (!initSnap.exists) {
      throw new McpToolError('NOT_FOUND', `Iniciativa "${input.initiativeId}" no encontrada.`);
    }

    const prev = initSnap.data();
    const changeDoc = {
      occurredAt,
      createdAt: now,
      actorId: actor.uid,
      actorName: actor.name,
      platformActorName:
        input.source === 'platform_audit' ? (input.platformActorName ?? null) : null,
      source: input.source,
      ide: input.ide,
      category: input.category,
      summary: input.summary,
      details: input.details ?? null
    };

    tx.create(changeRef, changeDoc);

    const prevLastMs = prev?.lastChangeAt ? toTimestampMs(prev.lastChangeAt) : null;
    if (prevLastMs === null || occurredAt.toMillis() >= prevLastMs) {
      tx.update(initRef, {
        lastChangeAt: occurredAt,
        lastChangeById: actor.uid,
        lastChangeByName: actor.name,
        lastChangeSummary: input.summary.slice(0, 200),
        updatedAt: now
      });
    } else {
      tx.update(initRef, { updatedAt: now });
    }

    return {
      changeId: changeRef.id,
      initiativeId: input.initiativeId,
      occurredAt,
      actorName: actor.name
    };
  });
}

// ===============================================================
// 8. sync_next_steps (idempotent by dedupeKey, never reopens closed)
// ===============================================================

export async function syncNextSteps(db: Firestore, actor: MemberContext, rawInput: unknown) {
  const input = SyncNextStepsInputSchema.parse(rawInput);
  const initRef = db.collection('initiatives').doc(input.initiativeId);
  const stepsCol = initRef.collection('next_steps');
  const now = Timestamp.now();

  return db.runTransaction(async (tx) => {
    const [initSnap, stepsSnap] = await Promise.all([tx.get(initRef), tx.get(stepsCol)]);
    if (!initSnap.exists) {
      throw new McpToolError('NOT_FOUND', `Iniciativa "${input.initiativeId}" no encontrada.`);
    }

    const existingMap = new Map<string, Record<string, unknown>>();
    for (const d of stepsSnap.docs) {
      existingMap.set(d.id, d.data() as Record<string, unknown>);
    }

    const created: string[] = [];
    const updated: string[] = [];
    const skippedClosed: string[] = [];

    for (const item of input.steps) {
      const stepId = item.dedupeKey ?? deriveDedupeKey(item.title);
      const current = existingMap.get(stepId);
      const stepRef = stepsCol.doc(stepId);

      if (current) {
        const currentStatus = current.status as NextStepStatus;
        if (currentStatus === 'done' || currentStatus === 'dismissed') {
          skippedClosed.push(stepId);
          continue;
        }

        const updatedDoc = {
          ...current,
          title: item.title,
          rationale: item.rationale !== undefined ? item.rationale : (current.rationale ?? null),
          priority: item.priority,
          assigneeId:
            item.assigneeId !== undefined ? item.assigneeId : (current.assigneeId ?? null),
          dueDate: item.dueDate !== undefined ? item.dueDate : (current.dueDate ?? null),
          updatedAt: now
        };
        tx.set(stepRef, updatedDoc);
        existingMap.set(stepId, updatedDoc);
        updated.push(stepId);
      } else {
        const newDoc = {
          dedupeKey: stepId,
          title: item.title,
          rationale: item.rationale ?? null,
          priority: item.priority,
          status: 'suggested' as NextStepStatus,
          origin: item.origin ?? 'ai_suggested',
          assigneeId: item.assigneeId ?? null,
          dueDate: item.dueDate ?? null,
          createdBy: actor.uid,
          createdAt: now,
          updatedAt: now,
          completedBy: null,
          completedAt: null
        };
        tx.set(stepRef, newDoc);
        existingMap.set(stepId, newDoc);
        created.push(stepId);
      }
    }

    const counters = computeNextStepCounters(
      Array.from(existingMap.values()) as Array<{ status?: string; priority?: string }>
    );
    tx.update(initRef, {
      ...counters,
      updatedAt: now
    });

    return {
      created,
      updated,
      skippedClosed,
      openNextStepsCount: counters.openNextStepsCount
    };
  });
}

// ===============================================================
// 9. update_next_step
// ===============================================================

export async function updateNextStep(db: Firestore, actor: MemberContext, rawInput: unknown) {
  const input = UpdateNextStepInputSchema.parse(rawInput);
  const initRef = db.collection('initiatives').doc(input.initiativeId);
  const stepsCol = initRef.collection('next_steps');
  const now = Timestamp.now();

  return db.runTransaction(async (tx) => {
    const [initSnap, stepsSnap] = await Promise.all([tx.get(initRef), tx.get(stepsCol)]);
    if (!initSnap.exists) {
      throw new McpToolError('NOT_FOUND', `Iniciativa "${input.initiativeId}" no encontrada.`);
    }

    const existingMap = new Map<string, Record<string, unknown>>();
    for (const d of stepsSnap.docs) {
      existingMap.set(d.id, d.data() as Record<string, unknown>);
    }

    const current = existingMap.get(input.stepId);
    if (!current) {
      throw new McpToolError(
        'NOT_FOUND',
        `Próximo paso "${input.stepId}" no encontrado en "${input.initiativeId}".`
      );
    }

    const nextStatus = (input.status ?? current.status) as NextStepStatus;
    const isClosing = nextStatus === 'done' || nextStatus === 'dismissed';

    const updatedDoc: Record<string, unknown> = {
      ...current,
      status: nextStatus,
      priority: input.priority ?? current.priority,
      assigneeId:
        input.assigneeId !== undefined ? input.assigneeId : (current.assigneeId ?? null),
      dueDate: input.dueDate !== undefined ? input.dueDate : (current.dueDate ?? null),
      updatedAt: now,
      completedBy: isClosing
        ? (current.status === nextStatus ? (current.completedBy ?? actor.uid) : actor.uid)
        : null,
      completedAt: isClosing
        ? (current.status === nextStatus ? (current.completedAt ?? now) : now)
        : null
    };

    tx.set(stepsCol.doc(input.stepId), updatedDoc);
    existingMap.set(input.stepId, updatedDoc);

    const counters = computeNextStepCounters(
      Array.from(existingMap.values()) as Array<{ status?: string; priority?: string }>
    );
    tx.update(initRef, {
      ...counters,
      updatedAt: now
    });

    return {
      step: { stepId: input.stepId, ...updatedDoc },
      openNextStepsCount: counters.openNextStepsCount
    };
  });
}
