import { httpsCallable } from 'firebase/functions';
import { functions } from './firebase';

export interface PersonalTokenItem {
  tokenId: string;
  label: string;
  prefix: string;
  createdAt: string | null;
  expiresAt: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

export interface CreatedPersonalToken {
  token: string;
  tokenId: string;
  prefix: string;
  label: string;
  createdAt: string;
  expiresAt: string | null;
}

export async function listMyTokens(): Promise<PersonalTokenItem[]> {
  const fn = httpsCallable<undefined, { tokens: PersonalTokenItem[] }>(
    functions,
    'listMyTokens'
  );
  const result = await fn();
  return result.data.tokens ?? [];
}

export async function createPersonalToken(input: {
  label: string;
  expiresAt?: string | null;
}): Promise<CreatedPersonalToken> {
  const fn = httpsCallable<
    { label: string; expiresAt?: string | null },
    CreatedPersonalToken
  >(functions, 'createPersonalToken');
  const result = await fn(input);
  return result.data;
}

export async function revokePersonalToken(tokenId: string): Promise<{
  tokenId: string;
  revoked: boolean;
  alreadyRevoked: boolean;
}> {
  const fn = httpsCallable<
    { tokenId: string },
    { tokenId: string; revoked: boolean; alreadyRevoked: boolean }
  >(functions, 'revokePersonalToken');
  const result = await fn({ tokenId });
  return result.data;
}
