import {
  buildInitiativeId,
  computeNextStepCounters,
  deriveDedupeKey,
  normalizeSlug,
  UpsertClientInputSchema,
  type Change,
  type ChangeCategory,
  type Client,
  type Initiative,
  type InitiativeHealth,
  type InitiativeStatus,
  type LinkItem,
  type Member,
  type MemberRole,
  type NextStep,
  type NextStepPriority,
  type NextStepStatus,
  type OrganicMeta,
  type PaidMeta,
  type Vertical
} from '@redes-board/shared';
import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  writeBatch,
  type Unsubscribe
} from 'firebase/firestore';
import { db } from './firebase';

export type ChangeRecord = Change & { changeId: string };
export type NextStepRecord = NextStep & { stepId: string };

function emptyToNull(value: string | null | undefined): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function getFriendlyErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object') {
    const code = (err as { code?: string }).code;
    if (code === 'permission-denied') {
      return 'No tenés permisos para realizar esta acción.';
    }
    if (code === 'unavailable') {
      return 'Sin conexión con el servidor. Verificá tu red y reintentá.';
    }
    if (err instanceof Error && err.message) {
      return err.message;
    }
  }
  return fallback;
}

export { getFriendlyErrorMessage };

// ===============================================================
// Real-time subscriptions
// ===============================================================

export function subscribeMembers(
  onData: (members: Member[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'members'), orderBy('name', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as Member));
    },
    (err) => onError(err)
  );
}

export function subscribeClients(
  onData: (clients: Client[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'clients'), orderBy('name', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as Client));
    },
    (err) => onError(err)
  );
}

export function subscribeInitiatives(
  onData: (initiatives: Initiative[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'initiatives'), orderBy('updatedAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as Initiative));
    },
    (err) => onError(err)
  );
}

export function subscribeInitiativeDoc(
  initiativeId: string,
  onData: (initiative: Initiative | null) => void,
  onError: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'initiatives', initiativeId),
    (snap) => {
      onData(snap.exists() ? (snap.data() as Initiative) : null);
    },
    (err) => onError(err)
  );
}

export function subscribeInitiativeChanges(
  initiativeId: string,
  onData: (changes: ChangeRecord[]) => void,
  onError: (err: Error) => void,
  maxItems = 50
): Unsubscribe {
  const q = query(
    collection(db, 'initiatives', initiativeId, 'changes'),
    orderBy('occurredAt', 'desc'),
    limit(maxItems)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          changeId: d.id,
          ...(d.data() as Change)
        }))
      );
    },
    (err) => onError(err)
  );
}

export function subscribeInitiativeSteps(
  initiativeId: string,
  onData: (steps: NextStepRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'initiatives', initiativeId, 'next_steps'));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        stepId: d.id,
        ...(d.data() as NextStep)
      }));
      onData(items);
    },
    (err) => onError(err)
  );
}

// ===============================================================
// Clients mutations
// ===============================================================

export interface ClientFormPayload {
  clientId: string;
  name: string;
  hubClientId?: string | null;
  driveUrl?: string | null;
  notes?: string | null;
}

export async function createClient(payload: ClientFormPayload, actorUid: string): Promise<void> {
  const parsed = UpsertClientInputSchema.parse({
    clientId: normalizeSlug(payload.clientId),
    name: payload.name.trim(),
    hubClientId: emptyToNull(payload.hubClientId),
    driveUrl: emptyToNull(payload.driveUrl),
    notes: emptyToNull(payload.notes)
  });

  const ref = doc(db, 'clients', parsed.clientId);
  await runTransaction(db, async (tx) => {
    const existing = await tx.get(ref);
    if (existing.exists()) {
      throw new Error(`Ya existe un cliente con el identificador "${parsed.clientId}".`);
    }
    tx.set(ref, {
      clientId: parsed.clientId,
      name: parsed.name,
      hubClientId: parsed.hubClientId ?? null,
      driveUrl: parsed.driveUrl ?? null,
      notes: parsed.notes ?? null,
      createdBy: actorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  });
}

export async function updateClient(payload: ClientFormPayload): Promise<void> {
  const parsed = UpsertClientInputSchema.parse({
    clientId: payload.clientId,
    name: payload.name.trim(),
    hubClientId: emptyToNull(payload.hubClientId),
    driveUrl: emptyToNull(payload.driveUrl),
    notes: emptyToNull(payload.notes)
  });

  const ref = doc(db, 'clients', parsed.clientId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) {
      throw new Error(`El cliente "${parsed.clientId}" no existe.`);
    }
    const prev = snap.data();
    tx.update(ref, {
      name: parsed.name,
      hubClientId: parsed.hubClientId ?? null,
      driveUrl: parsed.driveUrl ?? null,
      notes: parsed.notes ?? null,
      createdBy: prev.createdBy,
      createdAt: prev.createdAt,
      updatedAt: serverTimestamp()
    });
  });
}

// ===============================================================
// Initiatives mutations
// ===============================================================

export interface CreateInitiativePayload {
  clientId: string;
  slug: string;
  vertical: Vertical;
  title: string;
  ownerId: string;
  status?: InitiativeStatus;
  health?: InitiativeHealth;
  currentStateSummary?: string;
  paid?: Partial<PaidMeta>;
  organic?: Partial<OrganicMeta>;
  links?: LinkItem[];
}

export async function createInitiative(payload: CreateInitiativePayload): Promise<string> {
  const cleanSlug = normalizeSlug(payload.slug || payload.title);
  if (!cleanSlug) {
    throw new Error('Indicá un título o slug válido para la iniciativa.');
  }
  const initiativeId = buildInitiativeId(payload.clientId, cleanSlug);
  const title = payload.title.trim();
  if (!title) {
    throw new Error('El título es obligatorio.');
  }

  const now = new Date();
  const defaultPeriod = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const links: LinkItem[] = [...(payload.links ?? [])];
  if (
    payload.vertical === 'social_organic' &&
    payload.organic?.gridSheetUrl &&
    !links.some((l) => l.url === payload.organic?.gridSheetUrl)
  ) {
    links.push({
      label: 'Grilla Google Sheets',
      url: payload.organic.gridSheetUrl,
      kind: 'grid_sheet'
    });
  }

  const paid: PaidMeta | null =
    payload.vertical === 'paid_media'
      ? {
          platforms: payload.paid?.platforms ?? [],
          budget: payload.paid?.budget ?? null,
          currency: payload.paid?.currency ?? 'ARS',
          startDate: emptyToNull(payload.paid?.startDate),
          endDate: emptyToNull(payload.paid?.endDate),
          objective: emptyToNull(payload.paid?.objective),
          kpiTarget: emptyToNull(payload.paid?.kpiTarget),
          adAccountIds: payload.paid?.adAccountIds ?? [],
          externalCampaignIds: payload.paid?.externalCampaignIds ?? [],
          auditSummary: null
        }
      : null;

  const organic: OrganicMeta | null =
    payload.vertical === 'social_organic'
      ? {
          channels: payload.organic?.channels ?? [],
          period: payload.organic?.period || defaultPeriod,
          gridSheetUrl: emptyToNull(payload.organic?.gridSheetUrl),
          gridSheetId: emptyToNull(payload.organic?.gridSheetId),
          contentPillars: payload.organic?.contentPillars ?? [],
          cadence: emptyToNull(payload.organic?.cadence),
          pendingApprovalsCount: payload.organic?.pendingApprovalsCount ?? null
        }
      : null;

  const ref = doc(db, 'initiatives', initiativeId);
  await runTransaction(db, async (tx) => {
    const existing = await tx.get(ref);
    if (existing.exists()) {
      throw new Error(`Ya existe una iniciativa con ID "${initiativeId}".`);
    }
    tx.set(ref, {
      initiativeId,
      clientId: payload.clientId,
      slug: cleanSlug,
      vertical: payload.vertical,
      title: title.slice(0, 120),
      ownerId: payload.ownerId,
      collaboratorIds: [],
      status: payload.status ?? 'briefing',
      health: payload.health ?? 'on_track',
      currentStateSummary: (payload.currentStateSummary ?? '').trim().slice(0, 2000),
      links,
      paid,
      organic,
      lastChangeAt: null,
      lastChangeById: null,
      lastChangeByName: null,
      lastChangeSummary: null,
      openNextStepsCount: 0,
      suggestedNextStepsCount: 0,
      highPriorityStepsCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  });

  return initiativeId;
}

export async function updateInitiativeFields(
  initiativeId: string,
  patch: Partial<{
    title: string;
    status: InitiativeStatus;
    health: InitiativeHealth;
    ownerId: string;
    collaboratorIds: string[];
    currentStateSummary: string;
    links: LinkItem[];
    paid: PaidMeta | null;
    organic: OrganicMeta | null;
  }>
): Promise<void> {
  const ref = doc(db, 'initiatives', initiativeId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) {
      throw new Error('La iniciativa ya no existe.');
    }
    const prev = snap.data() as Initiative;
    const nextTitle = patch.title !== undefined ? patch.title.trim().slice(0, 120) : prev.title;
    if (!nextTitle) {
      throw new Error('El título no puede quedar vacío.');
    }

    const updateData: Record<string, unknown> = {
      title: nextTitle,
      status: patch.status ?? prev.status,
      health: patch.health ?? prev.health,
      ownerId: patch.ownerId ?? prev.ownerId,
      collaboratorIds: patch.collaboratorIds ?? prev.collaboratorIds,
      currentStateSummary:
        patch.currentStateSummary !== undefined
          ? patch.currentStateSummary.trim().slice(0, 2000)
          : prev.currentStateSummary,
      links: patch.links ?? prev.links,
      paid: prev.vertical === 'paid_media' ? (patch.paid ?? prev.paid) : null,
      organic: prev.vertical === 'social_organic' ? (patch.organic ?? prev.organic) : null,
      updatedAt: serverTimestamp()
    };

    tx.update(ref, updateData);
  });
}

// ===============================================================
// Changes (append-only from web UI)
// ===============================================================

export async function logManualChange(
  initiativeId: string,
  actor: Member,
  payload: {
    category: ChangeCategory;
    summary: string;
    details?: string | null;
  }
): Promise<void> {
  const summary = payload.summary.trim().slice(0, 240);
  if (!summary) {
    throw new Error('El resumen del cambio es obligatorio.');
  }
  const details = emptyToNull(payload.details)?.slice(0, 4000) ?? null;

  const initRef = doc(db, 'initiatives', initiativeId);
  const changeRef = doc(collection(db, 'initiatives', initiativeId, 'changes'));

  await runTransaction(db, async (tx) => {
    const initSnap = await tx.get(initRef);
    if (!initSnap.exists()) {
      throw new Error('La iniciativa no existe.');
    }
    tx.set(changeRef, {
      occurredAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      actorId: actor.uid,
      actorName: actor.name,
      platformActorName: null,
      source: 'web_ui',
      ide: 'web',
      category: payload.category,
      summary,
      details
    });
    tx.update(initRef, {
      lastChangeAt: serverTimestamp(),
      lastChangeById: actor.uid,
      lastChangeByName: actor.name,
      lastChangeSummary: summary.slice(0, 200),
      updatedAt: serverTimestamp()
    });
  });
}

// ===============================================================
// Next Steps (atomic batch with denormalized counters)
// ===============================================================

export async function addManualNextStep(
  initiativeId: string,
  actor: Member,
  payload: {
    title: string;
    rationale?: string | null;
    priority: NextStepPriority;
    assigneeId?: string | null;
    dueDate?: string | null;
  }
): Promise<void> {
  const title = payload.title.trim().slice(0, 200);
  if (!title) {
    throw new Error('El título del paso es obligatorio.');
  }

  const stepsCol = collection(db, 'initiatives', initiativeId, 'next_steps');
  const existingSnap = await getDocs(stepsCol);
  const existingIds = new Set(existingSnap.docs.map((d) => d.id));

  const baseKey = deriveDedupeKey(title, 72);
  let stepId = baseKey;
  let suffix = 2;
  while (existingIds.has(stepId)) {
    stepId = `${baseKey}-${suffix}`;
    suffix += 1;
  }

  const allSteps = existingSnap.docs.map((d) => d.data() as { status?: string; priority?: string });
  allSteps.push({ status: 'accepted', priority: payload.priority });
  const counters = computeNextStepCounters(allSteps);

  const batch = writeBatch(db);
  batch.set(doc(stepsCol, stepId), {
    dedupeKey: stepId,
    title,
    rationale: emptyToNull(payload.rationale)?.slice(0, 1000) ?? null,
    priority: payload.priority,
    status: 'accepted',
    origin: 'human',
    assigneeId: emptyToNull(payload.assigneeId) ?? actor.uid,
    dueDate: emptyToNull(payload.dueDate),
    createdBy: actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    completedBy: null,
    completedAt: null
  });
  batch.update(doc(db, 'initiatives', initiativeId), {
    ...counters,
    updatedAt: serverTimestamp()
  });

  await batch.commit();
}

export async function updateNextStepWeb(
  initiativeId: string,
  stepId: string,
  actor: Member,
  patch: Partial<{
    status: NextStepStatus;
    priority: NextStepPriority;
    assigneeId: string | null;
    dueDate: string | null;
  }>
): Promise<void> {
  const stepsCol = collection(db, 'initiatives', initiativeId, 'next_steps');
  const existingSnap = await getDocs(stepsCol);

  const currentDoc = existingSnap.docs.find((d) => d.id === stepId);
  if (!currentDoc) {
    throw new Error('El próximo paso ya no existe.');
  }
  const current = currentDoc.data() as NextStep;
  const nextStatus = patch.status ?? current.status;
  const nextPriority = patch.priority ?? current.priority;
  const isClosing = nextStatus === 'done' || nextStatus === 'dismissed';
  const wasSameStatus = current.status === nextStatus;

  const updatedStates = existingSnap.docs.map((d) => {
    if (d.id === stepId) {
      return { status: nextStatus, priority: nextPriority };
    }
    const data = d.data() as { status?: string; priority?: string };
    return { status: data.status, priority: data.priority };
  });
  const counters = computeNextStepCounters(updatedStates);

  const batch = writeBatch(db);
  batch.update(doc(stepsCol, stepId), {
    status: nextStatus,
    priority: nextPriority,
    assigneeId:
      patch.assigneeId !== undefined
        ? emptyToNull(patch.assigneeId)
        : (current.assigneeId ?? null),
    dueDate:
      patch.dueDate !== undefined ? emptyToNull(patch.dueDate) : (current.dueDate ?? null),
    completedBy: isClosing
      ? wasSameStatus
        ? (current.completedBy ?? actor.uid)
        : actor.uid
      : null,
    completedAt: isClosing
      ? wasSameStatus
        ? (current.completedAt ?? serverTimestamp())
        : serverTimestamp()
      : null,
    updatedAt: serverTimestamp()
  });
  batch.update(doc(db, 'initiatives', initiativeId), {
    ...counters,
    updatedAt: serverTimestamp()
  });

  await batch.commit();
}

// ===============================================================
// Team management (admin only)
// ===============================================================

export async function createMember(payload: {
  uid: string;
  name: string;
  email: string;
  role: MemberRole;
}): Promise<void> {
  const uid = payload.uid.trim();
  const name = payload.name.trim().slice(0, 80);
  const email = payload.email.trim().toLowerCase();

  if (!uid) {
    throw new Error('El UID de Firebase Auth es obligatorio.');
  }
  if (!name) {
    throw new Error('El nombre es obligatorio.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Ingresá un email válido.');
  }

  const ref = doc(db, 'members', uid);
  await runTransaction(db, async (tx) => {
    const existing = await tx.get(ref);
    if (existing.exists()) {
      throw new Error(`Ya existe un miembro con UID "${uid}".`);
    }
    tx.set(ref, {
      uid,
      name,
      email,
      role: payload.role,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  });
}

export async function updateMember(
  uid: string,
  patch: Partial<{ name: string; role: MemberRole; active: boolean }>
): Promise<void> {
  const ref = doc(db, 'members', uid);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) {
      throw new Error('El miembro no existe.');
    }
    const prev = snap.data() as Member;
    const nextName = patch.name !== undefined ? patch.name.trim().slice(0, 80) : prev.name;
    if (!nextName) {
      throw new Error('El nombre no puede quedar vacío.');
    }
    tx.update(ref, {
      name: nextName,
      role: patch.role ?? prev.role,
      active: patch.active ?? prev.active,
      updatedAt: serverTimestamp()
    });
  });
}
