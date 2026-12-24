import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';
import {
  createPersonalTokenForMember,
  getActiveMember,
  listPersonalTokensForMember,
  revokePersonalTokenForMember,
  type MemberRecord
} from '../auth/tokens.js';
import { McpToolError } from '../errors.js';

function mapToHttpsError(err: unknown): HttpsError {
  if (err instanceof HttpsError) {
    return err;
  }
  if (err instanceof McpToolError) {
    switch (err.code) {
      case 'UNAUTHENTICATED':
        return new HttpsError('unauthenticated', err.message);
      case 'FORBIDDEN':
        return new HttpsError('permission-denied', err.message);
      case 'NOT_FOUND':
        return new HttpsError('not-found', err.message);
      case 'INVALID_ARGUMENT':
        return new HttpsError('invalid-argument', err.message);
      case 'CONFLICT':
        return new HttpsError('already-exists', err.message);
      default:
        return new HttpsError('internal', err.message);
    }
  }
  if (err instanceof Error) {
    return new HttpsError('internal', err.message);
  }
  return new HttpsError('internal', 'Error interno inesperado.');
}

async function requireActiveCaller(
  db: Firestore,
  request: CallableRequest<unknown>
): Promise<MemberRecord> {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new HttpsError('unauthenticated', 'Debés iniciar sesión.');
  }
  const member = await getActiveMember(db, uid);
  if (!member) {
    throw new HttpsError('permission-denied', 'Tu cuenta no está habilitada en redes-board.');
  }
  return member;
}

export const createPersonalToken = onCall(async (request) => {
  try {
    const db = getFirestore();
    const caller = await requireActiveCaller(db, request);
    const data = (request.data ?? {}) as { label?: string; expiresAt?: string | null };
    return await createPersonalTokenForMember(db, caller.uid, {
      label: String(data.label ?? ''),
      expiresAt: data.expiresAt ?? null
    });
  } catch (err) {
    throw mapToHttpsError(err);
  }
});

export const listMyTokens = onCall(async (request) => {
  try {
    const db = getFirestore();
    const caller = await requireActiveCaller(db, request);
    return await listPersonalTokensForMember(db, caller.uid);
  } catch (err) {
    throw mapToHttpsError(err);
  }
});

export const revokePersonalToken = onCall(async (request) => {
  try {
    const db = getFirestore();
    const caller = await requireActiveCaller(db, request);
    const data = (request.data ?? {}) as { tokenId?: string };
    return await revokePersonalTokenForMember(db, caller, String(data.tokenId ?? ''));
  } catch (err) {
    throw mapToHttpsError(err);
  }
});
