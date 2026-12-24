import { createHash, randomBytes } from 'node:crypto';
import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import type { MemberRole } from '@redes-board/shared';
import { McpToolError, serializeTimestamps } from '../errors.js';

export const PAT_PREFIX = 'rb_';
const LAST_USED_THROTTLE_MS = 5 * 60 * 1000;

export interface MemberRecord {
  uid: string;
  name: string;
  email: string;
  role: MemberRole;
  active: boolean;
}

export interface MemberContext extends MemberRecord {
  tokenLabel: string;
  tokenHash: string;
}

export const CreatePersonalTokenInputSchema = z.object({
  label: z.string().trim().min(1, 'La etiqueta es obligatoria.').max(60),
  expiresAt: z.string().datetime({ offset: true }).nullable().optional()
});

export function hashToken(rawToken: string): string {
  return createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

export function generatePat(): { rawToken: string; tokenHash: string; prefix: string } {
  const rawToken = `${PAT_PREFIX}${randomBytes(24).toString('base64url')}`;
  const tokenHash = hashToken(rawToken);
  const prefix = rawToken.slice(0, 10);
  return { rawToken, tokenHash, prefix };
}

export async function getActiveMember(db: Firestore, uid: string): Promise<MemberRecord | null> {
  const snap = await db.collection('members').doc(uid).get();
  if (!snap.exists) {
    return null;
  }
  const data = snap.data() as Partial<MemberRecord> | undefined;
  if (!data || data.active !== true || !data.uid || !data.name || !data.email || !data.role) {
    return null;
  }
  return {
    uid: data.uid,
    name: data.name,
    email: data.email,
    role: data.role,
    active: true
  };
}

export async function authenticateBearerHeader(
  db: Firestore,
  authHeader: string | undefined
): Promise<MemberContext> {
  const genericMessage = 'Token inválido, revocado o miembro inactivo.';
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new McpToolError('UNAUTHENTICATED', genericMessage);
  }
  const rawToken = authHeader.slice('Bearer '.length).trim();
  if (!rawToken.startsWith(PAT_PREFIX) || rawToken.length < 20) {
    throw new McpToolError('UNAUTHENTICATED', genericMessage);
  }

  const tokenHash = hashToken(rawToken);
  const tokenRef = db.collection('api_tokens').doc(tokenHash);
  const tokenSnap = await tokenRef.get();
  if (!tokenSnap.exists) {
    throw new McpToolError('UNAUTHENTICATED', genericMessage);
  }

  const tokenData = tokenSnap.data() as {
    ownerUid?: string;
    label?: string;
    revokedAt?: Timestamp | null;
    expiresAt?: Timestamp | null;
    lastUsedAt?: Timestamp | null;
  };

  if (!tokenData.ownerUid || tokenData.revokedAt != null) {
    throw new McpToolError('UNAUTHENTICATED', genericMessage);
  }

  const now = new Date();
  if (tokenData.expiresAt instanceof Timestamp && tokenData.expiresAt.toDate() <= now) {
    throw new McpToolError('UNAUTHENTICATED', genericMessage);
  }

  const member = await getActiveMember(db, tokenData.ownerUid);
  if (!member) {
    throw new McpToolError('UNAUTHENTICATED', genericMessage);
  }

  const shouldUpdateLastUsed =
    !(tokenData.lastUsedAt instanceof Timestamp) ||
    now.getTime() - tokenData.lastUsedAt.toDate().getTime() >= LAST_USED_THROTTLE_MS;

  if (shouldUpdateLastUsed) {
    tokenRef.update({ lastUsedAt: Timestamp.fromDate(now) }).catch(() => {
      // Actualización best-effort para no romper la solicitud MCP.
    });
  }

  return {
    ...member,
    tokenLabel: tokenData.label ?? 'PAT',
    tokenHash
  };
}

export async function createPersonalTokenForMember(
  db: Firestore,
  memberUid: string,
  rawInput: { label: string; expiresAt?: string | null }
) {
  const input = CreatePersonalTokenInputSchema.parse(rawInput);
  const member = await getActiveMember(db, memberUid);
  if (!member) {
    throw new McpToolError('FORBIDDEN', 'El miembro no existe o está inactivo.');
  }

  const now = Timestamp.now();
  let expiresAt: Timestamp | null = null;
  if (input.expiresAt) {
    const parsedExpiry = new Date(input.expiresAt);
    if (parsedExpiry.getTime() <= now.toDate().getTime()) {
      throw new McpToolError('INVALID_ARGUMENT', 'La fecha de vencimiento debe ser futura.');
    }
    expiresAt = Timestamp.fromDate(parsedExpiry);
  }

  const { rawToken, tokenHash, prefix } = generatePat();
  await db.collection('api_tokens').doc(tokenHash).set({
    tokenHash,
    ownerUid: member.uid,
    label: input.label,
    prefix,
    createdAt: now,
    expiresAt,
    lastUsedAt: null,
    revokedAt: null,
    revokedBy: null
  });

  return serializeTimestamps({
    token: rawToken,
    tokenId: tokenHash,
    prefix,
    label: input.label,
    createdAt: now,
    expiresAt
  });
}

export async function listPersonalTokensForMember(db: Firestore, memberUid: string) {
  const snap = await db.collection('api_tokens').where('ownerUid', '==', memberUid).get();
  const items = snap.docs
    .map((docSnap) => {
      const data = docSnap.data();
      return {
        tokenId: docSnap.id,
        label: String(data.label ?? ''),
        prefix: String(data.prefix ?? ''),
        createdAt: data.createdAt ?? null,
        expiresAt: data.expiresAt ?? null,
        lastUsedAt: data.lastUsedAt ?? null,
        revokedAt: data.revokedAt ?? null
      };
    })
    .sort((a, b) => {
      const aMs = a.createdAt instanceof Timestamp ? a.createdAt.toMillis() : 0;
      const bMs = b.createdAt instanceof Timestamp ? b.createdAt.toMillis() : 0;
      return bMs - aMs;
    });

  return serializeTimestamps({ tokens: items });
}

export async function revokePersonalTokenForMember(
  db: Firestore,
  caller: MemberRecord,
  tokenId: string
) {
  if (!tokenId || typeof tokenId !== 'string') {
    throw new McpToolError('INVALID_ARGUMENT', 'tokenId es obligatorio.');
  }

  const tokenRef = db.collection('api_tokens').doc(tokenId);
  const snap = await tokenRef.get();
  if (!snap.exists) {
    throw new McpToolError('NOT_FOUND', 'Token no encontrado.');
  }

  const data = snap.data() as { ownerUid?: string; revokedAt?: Timestamp | null };
  if (data.ownerUid !== caller.uid && caller.role !== 'admin') {
    throw new McpToolError('FORBIDDEN', 'No tenés permiso para revocar este token.');
  }

  if (data.revokedAt != null) {
    return serializeTimestamps({
      tokenId,
      revoked: true,
      alreadyRevoked: true,
      revokedAt: data.revokedAt
    });
  }

  const now = Timestamp.now();
  await tokenRef.update({
    revokedAt: now,
    revokedBy: caller.uid
  });

  return serializeTimestamps({
    tokenId,
    revoked: true,
    alreadyRevoked: false,
    revokedAt: now
  });
}
