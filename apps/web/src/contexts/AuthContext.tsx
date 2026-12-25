import { type Member } from '@redes-board/shared';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User
} from 'firebase/auth';
import { doc, onSnapshot, type Unsubscribe } from 'firebase/firestore';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from 'react';
import { allowedEmailDomain, auth, db } from '../lib/firebase';

export type AuthStatus =
  | 'loading'
  | 'unauthenticated'
  | 'unauthorized'
  | 'error'
  | 'authenticated';

interface AuthContextValue {
  authStatus: AuthStatus;
  firebaseUser: User | null;
  member: Member | null;
  unauthorizedReason: 'not_found' | 'inactive' | 'domain' | null;
  errorMessage: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  retryAuth: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authStatus, setAuthStatus] = useState<AuthStatus>('loading');
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [member, setMember] = useState<Member | null>(null);
  const [unauthorizedReason, setUnauthorizedReason] = useState<
    'not_found' | 'inactive' | 'domain' | null
  >(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    let memberUnsub: Unsubscribe | null = null;

    const cleanupMemberSub = () => {
      if (memberUnsub) {
        memberUnsub();
        memberUnsub = null;
      }
    };

    const authUnsub = onAuthStateChanged(auth, (user) => {
      cleanupMemberSub();
      setErrorMessage(null);
      setUnauthorizedReason(null);

      if (!user) {
        setFirebaseUser(null);
        setMember(null);
        setAuthStatus('unauthenticated');
        return;
      }

      setFirebaseUser(user);

      if (allowedEmailDomain) {
        const email = (user.email ?? '').toLowerCase();
        if (!email.endsWith(`@${allowedEmailDomain}`)) {
          setMember(null);
          setUnauthorizedReason('domain');
          setAuthStatus('unauthorized');
          return;
        }
      }

      setAuthStatus('loading');
      memberUnsub = onSnapshot(
        doc(db, 'members', user.uid),
        (snap) => {
          if (!snap.exists()) {
            setMember(null);
            setUnauthorizedReason('not_found');
            setAuthStatus('unauthorized');
            return;
          }
          const data = snap.data() as Member;
          if (!data.active) {
            setMember(null);
            setUnauthorizedReason('inactive');
            setAuthStatus('unauthorized');
            return;
          }
          setMember(data);
          setUnauthorizedReason(null);
          setAuthStatus('authenticated');
        },
        (err) => {
          setMember(null);
          const code = (err as { code?: string }).code;
          if (code === 'permission-denied') {
            // Expected when the user is missing from members/{uid} or active == false
            setUnauthorizedReason('not_found');
            setAuthStatus('unauthorized');
            return;
          }
          setErrorMessage('No se pudo verificar tu cuenta. Revisá la conexión y reintentá.');
          setAuthStatus('error');
        }
      );
    });

    return () => {
      cleanupMemberSub();
      authUnsub();
    };
  }, [retryTick]);

  const signInWithGoogle = useCallback(async () => {
    setErrorMessage(null);
    const provider = new GoogleAuthProvider();
    if (allowedEmailDomain) {
      provider.setCustomParameters({ hd: allowedEmailDomain });
    }
    try {
      await signInWithPopup(auth, provider);
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      if (code === 'auth/popup-blocked') {
        setErrorMessage('El navegador bloqueó la ventana de Google. Permití popups y reintentá.');
        return;
      }
      setErrorMessage('No se pudo iniciar sesión con Google. Reintentá en unos segundos.');
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setErrorMessage(null);
    await signOut(auth);
  }, []);

  const retryAuth = useCallback(() => {
    setRetryTick((t) => t + 1);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      authStatus,
      firebaseUser,
      member,
      unauthorizedReason,
      errorMessage,
      signInWithGoogle,
      signOutUser,
      retryAuth
    }),
    [
      authStatus,
      firebaseUser,
      member,
      unauthorizedReason,
      errorMessage,
      signInWithGoogle,
      signOutUser,
      retryAuth
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
