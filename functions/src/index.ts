import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { setGlobalOptions } from 'firebase-functions/v2';
import { onRequest } from 'firebase-functions/v2/https';
import { DEFAULT_STALE_DAYS, VERTICALS } from '@redes-board/shared';
import { handleMcpHttpRequest } from './mcp/server.js';

setGlobalOptions({ region: 'southamerica-east1' });
initializeApp();

export const health = onRequest((_req, res) => {
  res.status(200).json({
    ok: true,
    service: 'redes-board-functions',
    version: '0.1.0',
    verticals: VERTICALS,
    defaultStaleDays: DEFAULT_STALE_DAYS
  });
});

export const mcp = onRequest(async (req, res) => {
  await handleMcpHttpRequest(getFirestore(), req, res);
});

export {
  createPersonalToken,
  listMyTokens,
  revokePersonalToken
} from './callables/tokens.js';
