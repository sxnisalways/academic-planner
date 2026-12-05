import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
  type Unsubscribe,
  type User,
  type UserCredential,
} from 'firebase/auth';
import { getFirebaseApp } from './config';

export type AuthStatus =
  | 'checking'
  | 'signed_in'
  | 'signed_out'
  | 'error'
  | 'unconfigured';

export type AuthErrorKind =
  | 'network'
  | 'unauthorized_domain'
  | 'popup_blocked'
  | 'cancelled'
  | 'redirect_incomplete'
  | 'not_configured'
  | 'invalid_config'
  | 'unknown';

export interface AuthErrorInfo {
  kind: AuthErrorKind;
  code: string;
  message: string;
}

export interface DeriveAuthStateParams {
  isConfigured: boolean;
  isInitialized: boolean;
  user: User | null;
  isOnline: boolean;
  error: AuthErrorInfo | null;
}

export const REDIRECT_PENDING_STORAGE_KEY =
  'academic_planner_google_redirect_pending';
export const REDIRECT_PENDING_MAX_AGE_MS = 5 * 60 * 1000;

let cachedAuth: Auth | null = null;
let redirectResultAuth: Auth | null = null;
let redirectResultPromise: Promise<UserCredential | null> | null = null;

function createCodedAuthError(code: string, message: string): Error & { code: string } {
  return Object.assign(new Error(message), { code });
}

function extractFirebaseErrorCode(error: unknown): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as { code?: unknown }).code === 'string'
  ) {
    return (error as { code: string }).code;
  }

  if (error instanceof Error) {
    const match = /\b(auth\/[a-z0-9-]+)\b/i.exec(error.message);
    if (match) {
      return match[1].toLowerCase();
    }
  }

  return 'auth/unknown';
}

function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

export function getFirebaseAuth(): Auth | null {
  const app = getFirebaseApp();
  if (!app) {
    return null;
  }

  if (cachedAuth && cachedAuth.app === app) {
    return cachedAuth;
  }

  cachedAuth = getAuth(app);
  return cachedAuth;
}

export function createGoogleAuthProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({
    prompt: 'select_account',
  });
  return provider;
}

export function markRedirectPending(nowMs: number = Date.now()): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(REDIRECT_PENDING_STORAGE_KEY, String(nowMs));
    }
  } catch {
    // Ignore storage restrictions (e.g., Safari Private Browsing).
  }
}

export function clearRedirectPending(): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(REDIRECT_PENDING_STORAGE_KEY);
    }
  } catch {
    // Ignore storage restrictions.
  }
}

export function consumeRedirectPending(nowMs: number = Date.now()): boolean {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) {
      return false;
    }

    const raw = window.sessionStorage.getItem(REDIRECT_PENDING_STORAGE_KEY);
    window.sessionStorage.removeItem(REDIRECT_PENDING_STORAGE_KEY);
    if (!raw) {
      return false;
    }

    const timestamp = Number(raw);
    if (!Number.isFinite(timestamp)) {
      return false;
    }

    const age = nowMs - timestamp;
    return age >= 0 && age <= REDIRECT_PENDING_MAX_AGE_MS;
  } catch {
    return false;
  }
}

export function clearRedirectResultCache(): void {
  redirectResultAuth = null;
  redirectResultPromise = null;
}

export async function resolveGoogleRedirectResult(
  authInstance?: Auth | null,
): Promise<UserCredential | null> {
  const auth = authInstance !== undefined ? authInstance : getFirebaseAuth();
  if (!auth) {
    return null;
  }

  if (redirectResultPromise && redirectResultAuth === auth) {
    return redirectResultPromise;
  }

  redirectResultAuth = auth;
  redirectResultPromise = getRedirectResult(auth);
  return redirectResultPromise;
}

export async function startGoogleRedirectSignIn(
  authInstance?: Auth | null,
): Promise<UserCredential | null> {
  const auth = authInstance !== undefined ? authInstance : getFirebaseAuth();
  if (!auth) {
    throw createCodedAuthError(
      'auth/not-configured',
      'Firebase Authentication is not configured.',
    );
  }

  const provider = createGoogleAuthProvider();
  markRedirectPending();

  try {
    await signInWithRedirect(auth, provider);
    return null;
  } catch (error) {
    clearRedirectPending();
    if (extractFirebaseErrorCode(error) === 'auth/operation-not-supported-in-this-environment') {
      return await signInWithPopup(auth, createGoogleAuthProvider());
    }
    throw error;
  }
}

export async function startGooglePopupSignIn(
  authInstance?: Auth | null,
): Promise<UserCredential> {
  const auth = authInstance !== undefined ? authInstance : getFirebaseAuth();
  if (!auth) {
    throw createCodedAuthError(
      'auth/not-configured',
      'Firebase Authentication is not configured.',
    );
  }

  clearRedirectPending();
  return await signInWithPopup(auth, createGoogleAuthProvider());
}

export async function signOutFirebaseUser(
  authInstance?: Auth | null,
): Promise<void> {
  clearRedirectPending();
  const auth = authInstance !== undefined ? authInstance : getFirebaseAuth();
  if (!auth) {
    return;
  }

  await signOut(auth);
}

export function subscribeToAuthState(
  auth: Auth,
  onUser: (user: User | null) => void,
  onError: (error: unknown) => void,
): Unsubscribe {
  return onAuthStateChanged(auth, onUser, onError);
}

export function isLikelyNetworkAuthError(error: unknown): boolean {
  const code = extractFirebaseErrorCode(error);
  if (code === 'auth/network-request-failed' || code === 'auth/timeout') {
    return true;
  }
  if (code === 'auth/internal-error' && isBrowserOffline()) {
    return true;
  }
  return false;
}

export function mapFirebaseAuthError(error: unknown): AuthErrorInfo {
  const code = extractFirebaseErrorCode(error);

  if (code === 'auth/network-request-failed' || (code === 'auth/internal-error' && isBrowserOffline())) {
    return {
      kind: 'network',
      code,
      message:
        'ไม่สามารถตรวจสอบบัญชีได้ชั่วคราวเนื่องจากปัญหาเครือข่ายหรือออฟไลน์ ข้อมูลในเครื่องทั้งหมดยังคงใช้งานได้ตามปกติ',
    };
  }

  if (code === 'auth/timeout') {
    return {
      kind: 'network',
      code,
      message:
        'การเชื่อมต่อกับระบบยืนยันตัวตนใช้เวลานานเกินไป คุณยังสามารถใช้งานข้อมูลทั้งหมดในเครื่องต่อได้ และกดลองตรวจสอบอีกครั้งเมื่อออนไลน์',
    };
  }

  if (code === 'auth/unauthorized-domain') {
    return {
      kind: 'unauthorized_domain',
      code,
      message:
        'โดเมนของเว็บไซต์นี้ยังไม่ได้รับอนุญาตใน Firebase Console (Authentication > Settings > Authorized domains) กรุณาเพิ่มโดเมนก่อนลองใหม่',
    };
  }

  if (code === 'auth/popup-blocked') {
    return {
      kind: 'popup_blocked',
      code,
      message:
        'เบราว์เซอร์บล็อกหน้าต่างเข้าสู่ระบบแบบป๊อปอัป กรุณาอนุญาตป๊อปอัปหรือลองเข้าสู่ระบบด้วย Google อีกครั้ง',
    };
  }

  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    code === 'auth/redirect-cancelled-by-user'
  ) {
    return {
      kind: 'cancelled',
      code,
      message: 'ยกเลิกการเข้าสู่ระบบด้วย Google แล้ว คุณสามารถลองใหม่ได้ทุกเมื่อ',
    };
  }

  if (
    code === 'auth/redirect-incomplete' ||
    code === 'auth/web-storage-unsupported' ||
    code === 'auth/missing-initial-state'
  ) {
    return {
      kind: 'redirect_incomplete',
      code,
      message:
        'เบราว์เซอร์จำกัดข้อมูลชั่วคราวระหว่างการเปลี่ยนหน้า (พบได้ใน Safari) กรุณาลองเข้าสู่ระบบอีกครั้ง หรือใช้ตัวเลือกหน้าต่างป๊อปอัปสำรอง',
    };
  }

  if (code === 'auth/not-configured') {
    return {
      kind: 'not_configured',
      code,
      message:
        'ยังไม่ได้ตั้งค่า Firebase Web Configuration (VITE_FIREBASE_*) จึงยังไม่สามารถเข้าสู่ระบบได้ในขณะนี้',
    };
  }

  if (
    code === 'auth/invalid-api-key' ||
    code === 'auth/app-not-authorized' ||
    code === 'auth/operation-not-allowed' ||
    code === 'auth/invalid-app-credential'
  ) {
    return {
      kind: 'invalid_config',
      code,
      message:
        'การตั้งค่า Firebase Authentication หรือ Google Provider ไม่สมบูรณ์ กรุณาตรวจสอบการตั้งค่าใน Firebase Console และค่าคอนฟิกของแอป',
    };
  }

  if (code === 'auth/user-disabled') {
    return {
      kind: 'unknown',
      code,
      message: 'บัญชี Google นี้ถูกระงับการใช้งานในระบบยืนยันตัวตน กรุณาติดต่อผู้ดูแลโปรเจกต์',
    };
  }

  if (code === 'auth/too-many-requests') {
    return {
      kind: 'unknown',
      code,
      message: 'มีการพยายามเข้าสู่ระบบหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง',
    };
  }

  return {
    kind: 'unknown',
    code,
    message:
      'ไม่สามารถดำเนินการกับบัญชี Google ได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง (ข้อมูลในเครื่องของคุณยังปลอดภัย)',
  };
}

export function deriveAuthStateSnapshot({
  isConfigured,
  isInitialized,
  user,
  isOnline,
  error,
}: DeriveAuthStateParams): AuthStatus {
  if (!isConfigured) {
    return 'unconfigured';
  }

  if (!isInitialized) {
    return 'checking';
  }

  if (user !== null) {
    return 'signed_in';
  }

  if (error !== null && error.kind !== 'cancelled') {
    return 'error';
  }

  if (!isOnline) {
    return 'error';
  }

  return 'signed_out';
}

export function resetAuthModuleCacheForTests(): void {
  cachedAuth = null;
  clearRedirectResultCache();
  clearRedirectPending();
}
