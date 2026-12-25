import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions } from 'firebase/functions';

const FUNCTIONS_REGION = import.meta.env.VITE_FIREBASE_FUNCTIONS_REGION || 'southamerica-east1';

const isLocalHost =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

const hasApiKey = Boolean(import.meta.env.VITE_FIREBASE_API_KEY);

export const isEmulatorMode =
  import.meta.env.VITE_USE_EMULATORS === 'true' ||
  (import.meta.env.VITE_USE_EMULATORS !== 'false' && !hasApiKey && isLocalHost);

export const allowedEmailDomain = (import.meta.env.VITE_ALLOWED_EMAIL_DOMAIN ?? '')
  .trim()
  .toLowerCase()
  .replace(/^@/, '');

const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID || 'demo-redes-board';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'demo-local-api-key',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`,
  projectId,
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:000000000000:web:0000000000000000000000'
};

export const firebaseApp = initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
export const db = getFirestore(firebaseApp);
export const functions = getFunctions(firebaseApp, FUNCTIONS_REGION);

const EMULATOR_FLAG = '__REDES_BOARD_EMULATORS_CONNECTED__';

if (isEmulatorMode) {
  const g = globalThis as Record<string, unknown>;
  if (!g[EMULATOR_FLAG]) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
    connectFunctionsEmulator(functions, '127.0.0.1', 5001);
    g[EMULATOR_FLAG] = true;
  }
}

export function getDefaultMcpUrl(): string {
  const configured = import.meta.env.VITE_MCP_BASE_URL?.trim();
  if (configured) {
    return configured.endsWith('/mcp') ? configured : `${configured.replace(/\/$/, '')}/mcp`;
  }
  if (typeof window !== 'undefined' && window.location.origin) {
    if (isEmulatorMode) {
      return `http://127.0.0.1:5001/${projectId}/${FUNCTIONS_REGION}/mcp`;
    }
    return `${window.location.origin}/mcp`;
  }
  return 'https://<MCP_BASE_URL>/mcp';
}
