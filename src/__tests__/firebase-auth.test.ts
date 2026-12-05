import 'fake-indexeddb/auto';
import { deleteApp, getApps } from 'firebase/app';
import type { Auth, User, UserCredential } from 'firebase/auth';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const authMocks = vi.hoisted(() => {
  const mockSetCustomParameters = vi.fn();
  class MockGoogleAuthProvider {
    setCustomParameters = mockSetCustomParameters;
  }

  return {
    getAuth: vi.fn(),
    getRedirectResult: vi.fn(),
    onAuthStateChanged: vi.fn(),
    signInWithRedirect: vi.fn(),
    signInWithPopup: vi.fn(),
    signOut: vi.fn(),
    MockGoogleAuthProvider,
    mockSetCustomParameters,
  };
});

vi.mock('firebase/auth', () => ({
  getAuth: authMocks.getAuth,
  getRedirectResult: authMocks.getRedirectResult,
  GoogleAuthProvider: authMocks.MockGoogleAuthProvider,
  onAuthStateChanged: authMocks.onAuthStateChanged,
  signInWithRedirect: authMocks.signInWithRedirect,
  signInWithPopup: authMocks.signInWithPopup,
  signOut: authMocks.signOut,
}));

import {
  AcademicPlannerDatabase,
  bootstrapDatabase,
  createMilestone,
  createProject,
  createSemester,
  createSubject,
  createSubtask,
  createTask,
  DATABASE_NAME,
  DATABASE_SCHEMA_VERSION,
  getAllMilestones,
  getAllProjects,
  getAllSubtasks,
  getAllTasks,
  getDatabaseStoreCounts,
} from '@/database';
import {
  clearRedirectResultCache,
  consumeRedirectPending,
  DEFAULT_FIREBASE_WEB_CONFIG,
  deriveAuthStateSnapshot,
  EXPECTED_FIREBASE_PROJECT_ID,
  getFirebaseApp,
  getFirebaseAuth,
  isLikelyNetworkAuthError,
  mapFirebaseAuthError,
  markRedirectPending,
  readFirebaseConfig,
  REQUIRED_FIREBASE_ENV_KEYS,
  resetAuthModuleCacheForTests,
  resetFirebaseAppCacheForTests,
  resolveGoogleRedirectResult,
  signOutFirebaseUser,
  startGoogleRedirectSignIn,
  validateFirebaseConfig,
} from '@/firebase';

const createdDatabases: AcademicPlannerDatabase[] = [];

function createTestDatabase(suffix: string): AcademicPlannerDatabase {
  const dbName = `AcademicPlannerAuthGuardTest_${suffix}_${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
  const testDb = new AcademicPlannerDatabase(dbName);
  createdDatabases.push(testDb);
  return testDb;
}

function createValidEnv(): Record<string, string> {
  return {
    VITE_FIREBASE_API_KEY: 'AIzaSyTestPublicWebApiKeyOnly',
    VITE_FIREBASE_AUTH_DOMAIN: 'planner-a9922.firebaseapp.com',
    VITE_FIREBASE_PROJECT_ID: EXPECTED_FIREBASE_PROJECT_ID,
    VITE_FIREBASE_STORAGE_BUCKET: 'planner-a9922.firebasestorage.app',
    VITE_FIREBASE_MESSAGING_SENDER_ID: '123456789012',
    VITE_FIREBASE_APP_ID: '1:123456789012:web:abcdef123456',
  };
}

describe('Firebase Auth Phase 1 Integration & Local-First Protection', () => {
  const originalWindowDescriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    'window',
  );

  beforeEach(() => {
    vi.clearAllMocks();
    resetAuthModuleCacheForTests();
    resetFirebaseAppCacheForTests();
  });

  afterEach(async () => {
    await Promise.all(getApps().map((app) => deleteApp(app)));
    resetFirebaseAppCacheForTests();

    if (originalWindowDescriptor) {
      Object.defineProperty(globalThis, 'window', originalWindowDescriptor);
    } else {
      delete (globalThis as { window?: unknown }).window;
    }

    while (createdDatabases.length > 0) {
      const testDb = createdDatabases.pop();
      if (testDb) {
        await testDb.delete();
      }
    }
  });

  it('provides centralized planner-a9922 config by default, validates incomplete values, and initializes Firebase singleton once', () => {
    // Default centralized runtime config works without manual env vars
    const defaultResult = readFirebaseConfig({});
    expect(defaultResult).toEqual({
      configured: true,
      config: DEFAULT_FIREBASE_WEB_CONFIG,
    });
    if (defaultResult.configured) {
      expect(defaultResult.config.projectId).toBe(EXPECTED_FIREBASE_PROJECT_ID);
      expect(defaultResult.config.authDomain).toBe('planner-a9922.firebaseapp.com');
      expect(defaultResult.config.storageBucket).toBe(
        'planner-a9922.firebasestorage.app',
      );
      expect(defaultResult.config.messagingSenderId).toBeTruthy();
      expect(defaultResult.config.appId).toBeTruthy();
      expect(defaultResult.config.apiKey).toBeTruthy();
    }

    // Incomplete or placeholder configurations must not silently initialize
    const emptyValidation = validateFirebaseConfig({});
    expect(emptyValidation.configured).toBe(false);
    if (!emptyValidation.configured) {
      expect(emptyValidation.missingKeys).toEqual([...REQUIRED_FIREBASE_ENV_KEYS]);
    }

    const noFallbackEmpty = readFirebaseConfig({}, null);
    expect(noFallbackEmpty.configured).toBe(false);

    const wrongProjectResult = readFirebaseConfig(
      {
        ...createValidEnv(),
        VITE_FIREBASE_PROJECT_ID: 'other-project',
      },
      null,
    );
    expect(wrongProjectResult.configured).toBe(false);
    if (!wrongProjectResult.configured) {
      expect(wrongProjectResult.invalidReason).toContain(
        EXPECTED_FIREBASE_PROJECT_ID,
      );
    }

    const placeholderResult = readFirebaseConfig(
      {
        ...createValidEnv(),
        VITE_FIREBASE_API_KEY: '<your_api_key>',
      },
      null,
    );
    expect(placeholderResult.configured).toBe(false);

    // Singleton initialization guarantees a single Firebase App and Auth instance
    const firstApp = getFirebaseApp();
    const secondApp = getFirebaseApp();
    expect(firstApp).not.toBeNull();
    expect(firstApp).toBe(secondApp);
    expect(getApps()).toHaveLength(1);
    expect(firstApp?.options.projectId).toBe(EXPECTED_FIREBASE_PROJECT_ID);

    const fakeAuth = { app: firstApp, name: 'singleton-auth' } as unknown as Auth;
    authMocks.getAuth.mockReturnValue(fakeAuth);
    expect(getFirebaseAuth()).toBe(fakeAuth);
    expect(getFirebaseAuth()).toBe(fakeAuth);
    expect(authMocks.getAuth).toHaveBeenCalledTimes(1);
  });

  it('deduplicates getRedirectResult across StrictMode double mounts and resets on clearRedirectResultCache', async () => {
    const fakeAuth = { name: 'mock-auth' } as unknown as Auth;
    const fakeCredential = {
      user: { uid: 'uid-123', email: 'student@example.com' } as User,
    } as UserCredential;

    authMocks.getRedirectResult.mockResolvedValue(fakeCredential);

    const [firstResult, secondResult] = await Promise.all([
      resolveGoogleRedirectResult(fakeAuth),
      resolveGoogleRedirectResult(fakeAuth),
    ]);

    expect(authMocks.getRedirectResult).toHaveBeenCalledTimes(1);
    expect(firstResult).toBe(fakeCredential);
    expect(secondResult).toBe(fakeCredential);

    clearRedirectResultCache();
    await resolveGoogleRedirectResult(fakeAuth);
    expect(authMocks.getRedirectResult).toHaveBeenCalledTimes(2);
  });

  it('prefers signInWithRedirect with select_account prompt and only falls back to popup when redirect is unsupported', async () => {
    const fakeAuth = { name: 'mock-auth' } as unknown as Auth;

    authMocks.signInWithRedirect.mockResolvedValueOnce(undefined);
    const redirectReturn = await startGoogleRedirectSignIn(fakeAuth);
    expect(redirectReturn).toBeNull();
    expect(authMocks.signInWithRedirect).toHaveBeenCalledTimes(1);
    expect(authMocks.signInWithPopup).not.toHaveBeenCalled();
    expect(authMocks.mockSetCustomParameters).toHaveBeenCalledWith({
      prompt: 'select_account',
    });

    // Does NOT fall back to popup on network or domain errors
    authMocks.signInWithRedirect.mockRejectedValueOnce({
      code: 'auth/network-request-failed',
    });
    await expect(startGoogleRedirectSignIn(fakeAuth)).rejects.toMatchObject({
      code: 'auth/network-request-failed',
    });
    expect(authMocks.signInWithPopup).not.toHaveBeenCalled();

    // Falls back cleanly when environment explicitly disallows redirect
    const fallbackCred = {
      user: { uid: 'uid-popup', email: 'popup@example.com' } as User,
    } as UserCredential;
    authMocks.signInWithRedirect.mockRejectedValueOnce({
      code: 'auth/operation-not-supported-in-this-environment',
    });
    authMocks.signInWithPopup.mockResolvedValueOnce(fallbackCred);

    const fallbackResult = await startGoogleRedirectSignIn(fakeAuth);
    expect(fallbackResult).toBe(fallbackCred);
    expect(authMocks.signInWithPopup).toHaveBeenCalledTimes(1);
  });

  it('distinguishes checking, signed_in, signed_out, unconfigured, and network errors without confusing offline with signed_out', () => {
    const mockUser = { uid: 'u1', email: 'u1@example.com' } as User;
    const netErr = mapFirebaseAuthError({ code: 'auth/network-request-failed' });
    const cancelledErr = mapFirebaseAuthError({ code: 'auth/popup-closed-by-user' });

    expect(
      deriveAuthStateSnapshot({
        isConfigured: false,
        isInitialized: false,
        user: null,
        isOnline: false,
        error: null,
      }),
    ).toBe('unconfigured');

    expect(
      deriveAuthStateSnapshot({
        isConfigured: true,
        isInitialized: false,
        user: null,
        isOnline: true,
        error: null,
      }),
    ).toBe('checking');

    // Offline while unauthenticated MUST report error, NEVER signed_out
    expect(
      deriveAuthStateSnapshot({
        isConfigured: true,
        isInitialized: true,
        user: null,
        isOnline: false,
        error: null,
      }),
    ).toBe('error');

    expect(
      deriveAuthStateSnapshot({
        isConfigured: true,
        isInitialized: true,
        user: null,
        isOnline: true,
        error: netErr,
      }),
    ).toBe('error');

    // Offline with cached Firebase user still shows signed_in
    expect(
      deriveAuthStateSnapshot({
        isConfigured: true,
        isInitialized: true,
        user: mockUser,
        isOnline: false,
        error: null,
      }),
    ).toBe('signed_in');

    // User cancellation remains cleanly in signed_out
    expect(
      deriveAuthStateSnapshot({
        isConfigured: true,
        isInitialized: true,
        user: null,
        isOnline: true,
        error: cancelledErr,
      }),
    ).toBe('signed_out');
  });

  it('maps Firebase error codes to user-friendly Thai messages without leaking raw stack traces', () => {
    expect(isLikelyNetworkAuthError({ code: 'auth/network-request-failed' })).toBe(
      true,
    );
    expect(isLikelyNetworkAuthError({ code: 'auth/timeout' })).toBe(true);
    expect(isLikelyNetworkAuthError({ code: 'auth/unauthorized-domain' })).toBe(
      false,
    );

    const domainErr = mapFirebaseAuthError({ code: 'auth/unauthorized-domain' });
    expect(domainErr.kind).toBe('unauthorized_domain');
    expect(domainErr.message).toContain('Authorized domains');

    const redirectErr = mapFirebaseAuthError({ code: 'auth/redirect-incomplete' });
    expect(redirectErr.kind).toBe('redirect_incomplete');
    expect(redirectErr.message).toContain('Safari');

    const rawInternalError = new Error(
      'INTERNAL_STACK_SECRET_TOKEN at firebase_auth.js:999:12',
    );
    const mappedUnknown = mapFirebaseAuthError(rawInternalError);
    expect(mappedUnknown.kind).toBe('unknown');
    expect(mappedUnknown.message).not.toContain('INTERNAL_STACK_SECRET_TOKEN');
    expect(mappedUnknown.message).not.toContain('firebase_auth.js');
  });

  it('tracks pending Safari redirect flags safely and ignores expired or restricted storage', () => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        sessionStorage: {
          getItem: (key: string) => store.get(key) ?? null,
          setItem: (key: string, val: string) => {
            store.set(key, val);
          },
          removeItem: (key: string) => {
            store.delete(key);
          },
        },
      },
    });

    markRedirectPending(1_000_000);
    expect(consumeRedirectPending(1_030_000)).toBe(true);
    // Consumed once -> cleared
    expect(consumeRedirectPending(1_030_000)).toBe(false);

    // Expired (> 5 min) returns false
    markRedirectPending(1_000_000);
    expect(consumeRedirectPending(1_000_000 + 6 * 60 * 1000)).toBe(false);

    // Throwing sessionStorage (Safari Private Mode) must never throw
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        sessionStorage: {
          getItem: () => {
            throw new Error('SecurityError');
          },
          setItem: () => {
            throw new Error('QuotaExceededError');
          },
          removeItem: () => {
            throw new Error('SecurityError');
          },
        },
      },
    });
    expect(() => markRedirectPending()).not.toThrow();
    expect(() => consumeRedirectPending()).not.toThrow();
    expect(consumeRedirectPending()).toBe(false);
  });

  it('preserves AcademicPlannerDB schema v3 and leaves all 7 tables and record IDs intact across sign-in and sign-out', async () => {
    expect(DATABASE_NAME).toBe('AcademicPlannerDB');
    expect(DATABASE_SCHEMA_VERSION).toBe(3);

    const testDb = createTestDatabase('protection');
    await bootstrapDatabase(testDb);

    const sem = await createSemester(
      { id: 'sem-keep-1', name: '1/2569', academicYear: 2569, term: '1', isCurrent: true },
      testDb,
    );
    const sub = await createSubject(
      {
        id: 'sub-keep-1',
        name: 'โครงสร้างข้อมูล',
        code: 'CS101',
        semesterId: sem.id,
        color: 'sage',
      },
      testDb,
    );
    const proj = await createProject(
      { id: 'proj-keep-1', title: 'โปรเจกต์จบ', subjectId: sub.id },
      testDb,
    );
    const ms = await createMilestone(
      {
        id: 'ms-keep-1',
        projectId: proj.id,
        title: 'ส่งบทที่ 1',
        dueDate: '2026-12-20',
      },
      testDb,
    );
    const task = await createTask(
      {
        id: 'task-keep-1',
        title: 'อ่านเอกสารประกอบ',
        subjectId: sub.id,
        projectId: proj.id,
        milestoneId: ms.id,
        scheduledDate: '2026-12-10',
      },
      testDb,
    );
    await createSubtask(
      { id: 'subtask-keep-1', taskId: task.id, title: 'สรุปย่อหน้าแรก' },
      testDb,
    );

    const countsBefore = await getDatabaseStoreCounts(testDb);
    expect(countsBefore).toEqual({
      semesters: 1,
      subjects: 1,
      projects: 1,
      milestones: 1,
      tasks: 1,
      subtasks: 1,
      settings: 1,
    });

    const fakeAuth = { name: 'mock-auth' } as unknown as Auth;
    authMocks.signInWithRedirect.mockResolvedValueOnce(undefined);
    authMocks.signOut.mockResolvedValueOnce(undefined);

    await startGoogleRedirectSignIn(fakeAuth);
    await signOutFirebaseUser(fakeAuth);

    const countsAfter = await getDatabaseStoreCounts(testDb);
    expect(countsAfter).toEqual(countsBefore);
    expect((await testDb.semesters.toArray()).map((s) => s.id)).toEqual(['sem-keep-1']);
    expect((await testDb.subjects.toArray()).map((s) => s.id)).toEqual(['sub-keep-1']);
    expect((await getAllProjects({ includeArchived: true }, testDb)).map((p) => p.id)).toEqual([
      'proj-keep-1',
    ]);
    expect((await getAllMilestones(testDb)).map((m) => m.id)).toEqual(['ms-keep-1']);
    expect((await getAllTasks(testDb)).map((t) => t.id)).toEqual(['task-keep-1']);
    expect((await getAllSubtasks(testDb)).map((st) => st.id)).toEqual([
      'subtask-keep-1',
    ]);
  });
});
