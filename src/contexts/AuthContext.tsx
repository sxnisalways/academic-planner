import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { User } from 'firebase/auth';
import {
  clearRedirectPending,
  clearRedirectResultCache,
  deriveAuthStateSnapshot,
  getFirebaseAuth,
  mapFirebaseAuthError,
  readFirebaseConfig,
  resolveGoogleRedirectResult,
  signOutFirebaseUser,
  startGooglePopupSignIn,
  startGoogleRedirectSignIn,
  subscribeToAuthState,
  consumeRedirectPending,
  type AuthErrorInfo,
  type AuthStatus,
} from '@/firebase';

export interface AuthContextValue {
  user: User | null;
  loading: boolean;
  isAuthenticated: boolean;
  status: AuthStatus;
  isChecking: boolean;
  isBusy: boolean;
  error: AuthErrorInfo | null;
  isConfigured: boolean;
  configInvalidReason?: string;
  missingConfigKeys: readonly string[];
  showPopupFallback: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithGooglePopup: () => Promise<void>;
  signOut: () => Promise<void>;
  retryAuthCheck: () => Promise<void>;
  clearError: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

const AUTH_INIT_TIMEOUT_MS = 10_000;

function extractErrorCode(error: unknown): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as { code?: unknown }).code === 'string'
  ) {
    return (error as { code: string }).code;
  }
  return '';
}

function getInitialOnlineState(): boolean {
  return typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const configResult = useMemo(() => readFirebaseConfig(), []);
  const isConfigured = configResult.configured;

  const [user, setUser] = useState<User | null>(null);
  const [authStateReady, setAuthStateReady] = useState<boolean>(!isConfigured);
  const [redirectReady, setRedirectReady] = useState<boolean>(!isConfigured);
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [error, setError] = useState<AuthErrorInfo | null>(null);
  const [showPopupFallback, setShowPopupFallback] = useState<boolean>(false);
  const [isOnline, setIsOnline] = useState<boolean>(getInitialOnlineState);
  const [checkRevision, setCheckRevision] = useState<number>(0);

  const mountedRef = useRef<boolean>(true);
  const isBusyRef = useRef<boolean>(isBusy);
  isBusyRef.current = isBusy;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!isConfigured) {
      return;
    }

    const auth = getFirebaseAuth();
    if (!auth) {
      setAuthStateReady(true);
      setRedirectReady(true);
      setError(mapFirebaseAuthError({ code: 'auth/not-configured' }));
      return;
    }

    let effectActive = true;
    let initialAuthSettled = false;
    let initialRedirectSettled = false;
    let latestUser: User | null = auth.currentUser;
    let latestError: AuthErrorInfo | null = null;

    const finalizeIfBothReady = () => {
      if (!effectActive || !initialAuthSettled || !initialRedirectSettled) {
        return;
      }

      window.clearTimeout(timeoutId);

      if (latestUser === null && latestError === null) {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          const networkError = mapFirebaseAuthError({
            code: 'auth/network-request-failed',
          });
          latestError = networkError;
          setError(networkError);
        } else if (consumeRedirectPending()) {
          const redirectError = mapFirebaseAuthError({
            code: 'auth/redirect-incomplete',
          });
          latestError = redirectError;
          setError(redirectError);
          setShowPopupFallback(true);
        }
      }
    };

    const timeoutId = window.setTimeout(() => {
      if (!effectActive) {
        return;
      }

      if (!initialAuthSettled || !initialRedirectSettled) {
        initialAuthSettled = true;
        initialRedirectSettled = true;
        setAuthStateReady(true);
        setRedirectReady(true);

        if (auth.currentUser) {
          latestUser = auth.currentUser;
          setUser(auth.currentUser);
        } else if (!latestError) {
          const timeoutError = mapFirebaseAuthError({ code: 'auth/timeout' });
          latestError = timeoutError;
          setError(timeoutError);
        }
      }
    }, AUTH_INIT_TIMEOUT_MS);

    const unsubscribe = subscribeToAuthState(
      auth,
      (nextUser) => {
        if (!effectActive) {
          return;
        }

        latestUser = nextUser;
        setUser(nextUser);

        if (nextUser !== null) {
          latestError = null;
          setError(null);
          setShowPopupFallback(false);
          clearRedirectPending();
        }

        initialAuthSettled = true;
        setAuthStateReady(true);
        finalizeIfBothReady();
      },
      (authErr) => {
        if (!effectActive) {
          return;
        }

        const mapped = mapFirebaseAuthError(authErr);
        latestError = mapped;
        setError(mapped);
        initialAuthSettled = true;
        setAuthStateReady(true);
        finalizeIfBothReady();
      },
    );

    void resolveGoogleRedirectResult(auth)
      .then((credential) => {
        if (!effectActive) {
          return;
        }

        if (credential?.user) {
          latestUser = credential.user;
          latestError = null;
          setUser(credential.user);
          setError(null);
          setShowPopupFallback(false);
          clearRedirectPending();
        }

        initialRedirectSettled = true;
        setRedirectReady(true);
        finalizeIfBothReady();
      })
      .catch((redirectErr: unknown) => {
        if (!effectActive) {
          return;
        }

        clearRedirectPending();
        const mapped = mapFirebaseAuthError(redirectErr);
        latestError = mapped;
        setError(mapped);

        const rawCode = extractErrorCode(redirectErr);
        if (
          rawCode === 'auth/web-storage-unsupported' ||
          rawCode === 'auth/missing-initial-state' ||
          mapped.kind === 'redirect_incomplete'
        ) {
          setShowPopupFallback(true);
        }

        initialRedirectSettled = true;
        setRedirectReady(true);
        finalizeIfBothReady();
      });

    return () => {
      effectActive = false;
      window.clearTimeout(timeoutId);
      unsubscribe();
    };
  }, [isConfigured, checkRevision]);

  const status = deriveAuthStateSnapshot({
    isConfigured,
    isInitialized: !isConfigured || (authStateReady && redirectReady),
    user,
    isOnline,
    error,
  });

  const retryAuthCheck = useCallback(async () => {
    if (!isConfigured || isBusyRef.current) {
      return;
    }

    clearRedirectResultCache();
    setError(null);
    setShowPopupFallback(false);
    setAuthStateReady(false);
    setRedirectReady(false);
    setCheckRevision((prev) => prev + 1);
  }, [isConfigured]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const handleOnline = () => {
      setIsOnline(true);
      if (isConfigured && status === 'error' && error?.kind === 'network') {
        void retryAuthCheck();
      }
    };

    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [isConfigured, status, error?.kind, retryAuthCheck]);

  const signInWithGoogle = useCallback(async () => {
    if (isBusyRef.current || status === 'checking') {
      return;
    }

    if (!isConfigured) {
      setError(mapFirebaseAuthError({ code: 'auth/not-configured' }));
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setIsOnline(false);
      setError(mapFirebaseAuthError({ code: 'auth/network-request-failed' }));
      return;
    }

    setIsBusy(true);
    setError(null);

    try {
      const auth = getFirebaseAuth();
      const credential = await startGoogleRedirectSignIn(auth);
      if (mountedRef.current && credential?.user) {
        setUser(credential.user);
        setShowPopupFallback(false);
      }
    } catch (err) {
      if (mountedRef.current) {
        const mapped = mapFirebaseAuthError(err);
        setError(mapped);
        if (mapped.kind === 'popup_blocked' || mapped.kind === 'redirect_incomplete') {
          setShowPopupFallback(true);
        }
      }
    } finally {
      if (mountedRef.current) {
        setIsBusy(false);
      }
    }
  }, [isConfigured, status]);

  const signInWithGooglePopup = useCallback(async () => {
    if (isBusyRef.current || status === 'checking') {
      return;
    }

    if (!isConfigured) {
      setError(mapFirebaseAuthError({ code: 'auth/not-configured' }));
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setIsOnline(false);
      setError(mapFirebaseAuthError({ code: 'auth/network-request-failed' }));
      return;
    }

    setIsBusy(true);
    setError(null);

    try {
      const auth = getFirebaseAuth();
      const credential = await startGooglePopupSignIn(auth);
      if (mountedRef.current && credential.user) {
        setUser(credential.user);
        setShowPopupFallback(false);
      }
    } catch (err) {
      if (mountedRef.current) {
        setError(mapFirebaseAuthError(err));
      }
    } finally {
      if (mountedRef.current) {
        setIsBusy(false);
      }
    }
  }, [isConfigured, status]);

  const signOut = useCallback(async () => {
    if (isBusyRef.current) {
      return;
    }

    setIsBusy(true);
    setError(null);
    setShowPopupFallback(false);

    try {
      const auth = getFirebaseAuth();
      await signOutFirebaseUser(auth);
      if (mountedRef.current) {
        setUser(null);
      }
    } catch (err) {
      if (mountedRef.current) {
        setError(mapFirebaseAuthError(err));
      }
    } finally {
      if (mountedRef.current) {
        setIsBusy(false);
      }
    }
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const isChecking = status === 'checking';
  const loading = isChecking || isBusy;
  const isAuthenticated = status === 'signed_in' && user !== null;

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      isAuthenticated,
      status,
      isChecking,
      isBusy,
      error,
      isConfigured,
      configInvalidReason: !configResult.configured
        ? configResult.invalidReason
        : undefined,
      missingConfigKeys: !configResult.configured ? configResult.missingKeys : [],
      showPopupFallback,
      signInWithGoogle,
      signInWithGooglePopup,
      signOut,
      retryAuthCheck,
      clearError,
    }),
    [
      user,
      loading,
      isAuthenticated,
      status,
      isChecking,
      isBusy,
      error,
      isConfigured,
      configResult,
      showPopupFallback,
      signInWithGoogle,
      signInWithGooglePopup,
      signOut,
      retryAuthCheck,
      clearError,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
