import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/database';
import {
  createFirestoreSyncAdapter,
  getFirebaseAuth,
  getFirebaseFirestore,
} from '@/firebase';
import { useAuth } from '@/hooks/useAuth';
import { mapMigrationError, type MigrationErrorInfo } from '@/migration';
import {
  attachLocalMutationHooks,
  enqueueLocalMutations,
  getOrCreateDeviceId,
  resolveSyncConflict,
  runTwoWaySync,
  setSyncEnabledState,
  syncDb,
  type ConflictResolutionChoice,
  type SyncConflictRecord,
  type SyncCycleResult,
  type SyncStatus,
} from '@/sync';

export interface SyncContextValue {
  enabled: boolean;
  status: SyncStatus;
  isSyncing: boolean;
  isOnline: boolean;
  deviceId: string;
  lastSyncedAt: string | null;
  pendingOutboxCount: number;
  conflicts: SyncConflictRecord[];
  resolvingConflictKey: string | null;
  error: MigrationErrorInfo | null;
  lastCycleSummary: SyncCycleResult | null;
  enableSync: () => Promise<void>;
  disableSync: () => Promise<void>;
  syncNow: () => Promise<SyncCycleResult | null>;
  resolveConflict: (
    conflictKey: string,
    choice: ConflictResolutionChoice,
  ) => Promise<void>;
  clearError: () => void;
}

export const SyncContext = createContext<SyncContextValue | null>(null);

function getInitialOnline(): boolean {
  return typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
}

export function SyncProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated } = useAuth();
  const activeUid = isAuthenticated && user ? user.uid : null;
  const deviceId = useMemo(() => getOrCreateDeviceId(), []);

  const syncStateRecord = useLiveQuery(
    () => (activeUid ? syncDb.syncState.get(activeUid) : undefined),
    [activeUid],
  );
  const outboxEntries =
    useLiveQuery(
      () =>
        activeUid ? syncDb.outbox.where('uid').equals(activeUid).toArray() : [],
      [activeUid],
    ) ?? [];
  const conflicts =
    useLiveQuery(
      () =>
        activeUid
          ? syncDb.conflicts.where('uid').equals(activeUid).toArray()
          : [],
      [activeUid],
    ) ?? [];

  const enabled = Boolean(activeUid && syncStateRecord?.enabled);

  const [isSyncing, setIsSyncing] = useState(false);
  const [resolvingConflictKey, setResolvingConflictKey] = useState<string | null>(
    null,
  );
  const [isOnline, setIsOnline] = useState<boolean>(getInitialOnline);
  const [transientError, setTransientError] =
    useState<MigrationErrorInfo | null>(null);
  const [lastCycleSummary, setLastCycleSummary] =
    useState<SyncCycleResult | null>(null);

  const mountedRef = useRef(true);
  const isSyncingRef = useRef(isSyncing);
  isSyncingRef.current = isSyncing;
  const isOnlineRef = useRef(isOnline);
  isOnlineRef.current = isOnline;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const pendingFollowUpSyncRef = useRef(false);
  const debounceTimerRef = useRef<number | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  // Clear transient runtime UI state on user switch / sign-out
  useEffect(() => {
    setTransientError(null);
    setLastCycleSummary(null);
    setResolvingConflictKey(null);
    pendingFollowUpSyncRef.current = false;
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, [activeUid]);

  const syncNow = useCallback(async (): Promise<SyncCycleResult | null> => {
    if (!activeUid) {
      return null;
    }

    if (isSyncingRef.current) {
      pendingFollowUpSyncRef.current = true;
      return null;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setIsOnline(false);
      return null;
    }

    setIsSyncing(true);
    setTransientError(null);

    try {
      const adapter = createFirestoreSyncAdapter(getFirebaseFirestore());
      const result = await runTwoWaySync({
        uid: activeUid,
        deviceId,
        remoteAdapter: adapter,
        getActiveUid: () => getFirebaseAuth()?.currentUser?.uid ?? null,
      });

      if (mountedRef.current) {
        setLastCycleSummary(result);
        setTransientError(result.error);
      }
      return result;
    } catch (err) {
      const mapped = mapMigrationError(err);
      if (mountedRef.current) {
        setTransientError(mapped);
      }
      return null;
    } finally {
      if (mountedRef.current) {
        setIsSyncing(false);
        if (
          pendingFollowUpSyncRef.current &&
          enabledRef.current &&
          isOnlineRef.current
        ) {
          pendingFollowUpSyncRef.current = false;
          if (debounceTimerRef.current !== null) {
            window.clearTimeout(debounceTimerRef.current);
          }
          debounceTimerRef.current = window.setTimeout(() => {
            debounceTimerRef.current = null;
            void syncNow();
          }, 300);
        } else {
          pendingFollowUpSyncRef.current = false;
        }
      }
    }
  }, [activeUid, deviceId]);

  const scheduleDebouncedSync = useCallback(
    (delayMs: number) => {
      if (!activeUid || !enabledRef.current || !isOnlineRef.current) {
        return;
      }
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null;
        void syncNow();
      }, delayMs);
    },
    [activeUid, syncNow],
  );

  // Track online/offline & iOS Safari PWA foreground resume
  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const handleOnline = () => {
      setIsOnline(true);
      if (activeUid && enabledRef.current) {
        scheduleDebouncedSync(250);
      }
    };

    const handleOffline = () => {
      setIsOnline(false);
    };

    const handleVisibility = () => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible' &&
        activeUid &&
        enabledRef.current &&
        isOnlineRef.current
      ) {
        scheduleDebouncedSync(350);
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
    };
  }, [activeUid, scheduleDebouncedSync]);

  // Attach local Dexie hooks whenever signed in & sync enabled (captures offline edits)
  useEffect(() => {
    if (!activeUid || !enabled) {
      return;
    }

    const detachHooks = attachLocalMutationHooks(db, (events) => {
      void enqueueLocalMutations({
        uid: activeUid,
        events,
      }).then((queuedCount) => {
        if (queuedCount > 0 && isOnlineRef.current && enabledRef.current) {
          scheduleDebouncedSync(800);
        }
      });
    });

    return () => {
      detachHooks();
    };
  }, [activeUid, enabled, scheduleDebouncedSync]);

  // Attach Firestore snapshot listeners & trigger initial sync while online and enabled
  useEffect(() => {
    if (!activeUid || !enabled || !isOnline) {
      return;
    }

    let unsubscribeRemote: (() => void) | null = null;
    try {
      const adapter = createFirestoreSyncAdapter(getFirebaseFirestore());
      unsubscribeRemote = adapter.subscribeAllCollections(
        activeUid,
        () => {
          scheduleDebouncedSync(500);
        },
        (listenerErr) => {
          if (mountedRef.current) {
            setTransientError(mapMigrationError(listenerErr));
          }
        },
      );
    } catch (err) {
      setTransientError(mapMigrationError(err));
    }

    void syncNow();

    return () => {
      unsubscribeRemote?.();
    };
  }, [activeUid, enabled, isOnline, scheduleDebouncedSync, syncNow]);

  const enableSync = useCallback(async () => {
    if (!activeUid) {
      return;
    }
    setTransientError(null);
    await setSyncEnabledState(activeUid, true, deviceId);
  }, [activeUid, deviceId]);

  const disableSync = useCallback(async () => {
    if (!activeUid) {
      return;
    }
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    await setSyncEnabledState(activeUid, false, deviceId);
    if (mountedRef.current) {
      setTransientError(null);
    }
  }, [activeUid, deviceId]);

  const resolveConflict = useCallback(
    async (conflictKey: string, choice: ConflictResolutionChoice) => {
      if (!activeUid || resolvingConflictKey) {
        return;
      }

      setResolvingConflictKey(conflictKey);
      setTransientError(null);

      try {
        const adapter = createFirestoreSyncAdapter(getFirebaseFirestore());
        await resolveSyncConflict({
          uid: activeUid,
          deviceId,
          conflictKey,
          choice,
          remoteAdapter: adapter,
          getActiveUid: () => getFirebaseAuth()?.currentUser?.uid ?? null,
        });
      } catch (err) {
        if (mountedRef.current) {
          setTransientError(mapMigrationError(err));
        }
      } finally {
        if (mountedRef.current) {
          setResolvingConflictKey(null);
        }
      }
    },
    [activeUid, deviceId, resolvingConflictKey],
  );

  const clearError = useCallback(() => {
    setTransientError(null);
  }, []);

  const persistedError: MigrationErrorInfo | null =
    transientError ??
    (syncStateRecord?.lastErrorMessage
      ? {
          category: 'unknown',
          code: syncStateRecord.lastErrorCode ?? 'sync/error',
          messageTh: syncStateRecord.lastErrorMessage,
          retryable: true,
        }
      : null);

  let status: SyncStatus = 'disabled';
  if (enabled) {
    if (isSyncing) {
      status = 'syncing';
    } else if (conflicts.length > 0) {
      status = 'conflict';
    } else if (!isOnline) {
      status = 'offline_pending';
    } else if (persistedError) {
      status = 'error';
    } else if (syncStateRecord?.lastSyncedAt) {
      status = 'synced';
    } else {
      status = 'idle';
    }
  }

  const value = useMemo<SyncContextValue>(
    () => ({
      enabled,
      status,
      isSyncing,
      isOnline,
      deviceId,
      lastSyncedAt: syncStateRecord?.lastSyncedAt ?? null,
      pendingOutboxCount: outboxEntries.length,
      conflicts,
      resolvingConflictKey,
      error: persistedError,
      lastCycleSummary,
      enableSync,
      disableSync,
      syncNow,
      resolveConflict,
      clearError,
    }),
    [
      enabled,
      status,
      isSyncing,
      isOnline,
      deviceId,
      syncStateRecord?.lastSyncedAt,
      outboxEntries.length,
      conflicts,
      resolvingConflictKey,
      persistedError,
      lastCycleSummary,
      enableSync,
      disableSync,
      syncNow,
      resolveConflict,
      clearError,
    ],
  );

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}
