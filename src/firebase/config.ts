import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';

export const EXPECTED_FIREBASE_PROJECT_ID = 'planner-a9922' as const;

export const REQUIRED_FIREBASE_ENV_KEYS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
] as const;

export type FirebaseEnvKey = (typeof REQUIRED_FIREBASE_ENV_KEYS)[number];

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export type FirebaseConfigResult =
  | {
      configured: true;
      config: FirebaseWebConfig;
    }
  | {
      configured: false;
      missingKeys: FirebaseEnvKey[];
      invalidReason?: string;
    };

const ENV_KEY_TO_CONFIG_FIELD: Record<FirebaseEnvKey, keyof FirebaseWebConfig> = {
  VITE_FIREBASE_API_KEY: 'apiKey',
  VITE_FIREBASE_AUTH_DOMAIN: 'authDomain',
  VITE_FIREBASE_PROJECT_ID: 'projectId',
  VITE_FIREBASE_STORAGE_BUCKET: 'storageBucket',
  VITE_FIREBASE_MESSAGING_SENDER_ID: 'messagingSenderId',
  VITE_FIREBASE_APP_ID: 'appId',
};

let cachedApp: FirebaseApp | null = null;

function isPlaceholderValue(value: string): boolean {
  return (
    /^your_/i.test(value) ||
    /^<[^>]+>$/.test(value) ||
    /^REPLACE_WITH_/i.test(value) ||
    /^xxx+$/i.test(value)
  );
}

export function readFirebaseConfig(
  env?: Record<string, string | undefined>,
): FirebaseConfigResult {
  const sourceEnv =
    env ?? (import.meta.env as unknown as Record<string, string | undefined>);

  const missingKeys: FirebaseEnvKey[] = [];
  const resolved: Partial<FirebaseWebConfig> = {};

  for (const key of REQUIRED_FIREBASE_ENV_KEYS) {
    const rawValue = sourceEnv[key];
    const trimmed = typeof rawValue === 'string' ? rawValue.trim() : '';
    if (!trimmed || isPlaceholderValue(trimmed)) {
      missingKeys.push(key);
      continue;
    }
    const field = ENV_KEY_TO_CONFIG_FIELD[key];
    resolved[field] = trimmed;
  }

  if (missingKeys.length > 0) {
    return {
      configured: false,
      missingKeys,
    };
  }

  const config = resolved as FirebaseWebConfig;
  if (config.projectId !== EXPECTED_FIREBASE_PROJECT_ID) {
    return {
      configured: false,
      missingKeys: [],
      invalidReason: `VITE_FIREBASE_PROJECT_ID ต้องเป็น "${EXPECTED_FIREBASE_PROJECT_ID}" (พบ "${config.projectId}")`,
    };
  }

  return {
    configured: true,
    config,
  };
}

export function getFirebaseApp(): FirebaseApp | null {
  const result = readFirebaseConfig();
  if (!result.configured) {
    return null;
  }

  if (cachedApp) {
    return cachedApp;
  }

  if (getApps().length > 0) {
    cachedApp = getApp();
    return cachedApp;
  }

  cachedApp = initializeApp(result.config);
  return cachedApp;
}

export function resetFirebaseAppCacheForTests(): void {
  cachedApp = null;
}
