import { db, type AcademicPlannerDatabase } from '@/database';
import {
  areSerializedRecordsEqual,
  createMigrationError,
  getDifferingRecordFields,
  getRecordDisplayLabel,
  mapMigrationError,
  MIGRATION_TABLES,
  readLocalDataset,
  sanitizeRecordForFirestore,
  type MigrationErrorInfo,
  type MigrationTableName,
} from '@/migration';
import type { LocalMutationEvent } from './localHooks';
import { markRemoteSyncTransaction } from './localHooks';
import {
  makeBaselineKey,
  makeConflictKey,
  makeOutboxKey,
  syncDb,
  type AcademicPlannerSyncDatabase,
} from './syncDb';
import {
  SYNC_DELETE_TABLE_ORDER,
  type ConflictResolutionChoice,
  type OutboxEntry,
  type SyncConflictRecord,
  type SyncCycleResult,
  type SyncedBaselineRecord,
  type SyncRemoteAdapter,
  type SyncRemoteWriteOperation,
  type SyncStateRecord,
} from './types';

export const SETTINGS_FUNCTIONAL_FIELDS = [
  'id',
  'locale',
  'calendarEra',
  'weekStartsOn',
  'timezone',
  'schemaVersion',
  'themePreference',
  'notificationsEnabled',
  'notificationLeadDays',
  'lastBackupAt',
] as const;

const activeSyncUids = new Set<string>();

export function isSyncInFlightForUid(uid: string): boolean {
  return activeSyncUids.has(uid);
}

export function resetSyncLocksForTests(): void {
  activeSyncUids.clear();
}

export function isRemoteTombstone(
  record: Record<string, unknown> | undefined | null,
): boolean {
  return Boolean(record && record._deleted === true);
}

export function stripInternalSyncFields(
  record: Record<string, unknown>,
): Record<string, unknown> {
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (key.startsWith('_')) {
      continue;
    }
    cleaned[key] = value;
  }
  return sanitizeRecordForFirestore(cleaned);
}

export function createTombstonePayload(
  id: string,
  deletedAt: string,
  deviceId: string,
): Record<string, unknown> {
  return {
    id,
    _deleted: true,
    _deletedAt: deletedAt,
    _deletedByDeviceId: deviceId,
    updatedAt: deletedAt,
  };
}

export function areSemanticallyEqualSettings(
  localSettings: Record<string, unknown>,
  remoteSettings: Record<string, unknown>,
): boolean {
  for (const field of SETTINGS_FUNCTIONAL_FIELDS) {
    if (!areSerializedRecordsEqual(localSettings[field], remoteSettings[field])) {
      return false;
    }
  }
  return true;
}

function assertSyncUid(
  expectedUid: string,
  getActiveUid: () => string | null,
): void {
  const activeUid = getActiveUid();
  if (!activeUid) {
    throw createMigrationError(
      'unauthenticated',
      'auth/signed-out-during-sync',
      'คุณได้ออกจากระบบระหว่างซิงก์ ระบบหยุดการซิงก์ทันทีโดยไม่ลบข้อมูลในเครื่อง',
      false,
    );
  }
  if (activeUid !== expectedUid) {
    throw createMigrationError(
      'auth_changed',
      'auth/uid-mismatch',
      'บัญชีผู้ใช้ที่เข้าสู่ระบบเปลี่ยนแปลง ระบบหยุดการซิงก์เพื่อป้องกันข้อมูลปะปนข้ามบัญชี',
      false,
    );
  }
}

export async function getOrInitSyncState(
  uid: string,
  deviceId: string,
  syncDatabase: AcademicPlannerSyncDatabase = syncDb,
): Promise<SyncStateRecord> {
  const existing = await syncDatabase.syncState.get(uid);
  if (existing) {
    return existing;
  }

  const nowIso = new Date().toISOString();
  const initial: SyncStateRecord = {
    uid,
    enabled: false,
    deviceId,
    lastSyncedAt: null,
    lastPushAt: null,
    lastPullAt: null,
    lastErrorCode: null,
    lastErrorMessage: null,
    updatedAt: nowIso,
  };
  await syncDatabase.syncState.put(initial);
  return initial;
}

export async function setSyncEnabledState(
  uid: string,
  enabled: boolean,
  deviceId: string,
  syncDatabase: AcademicPlannerSyncDatabase = syncDb,
): Promise<SyncStateRecord> {
  const current = await getOrInitSyncState(uid, deviceId, syncDatabase);
  const next: SyncStateRecord = {
    ...current,
    enabled,
    deviceId,
    lastErrorCode: enabled ? null : current.lastErrorCode,
    lastErrorMessage: enabled ? null : current.lastErrorMessage,
    updatedAt: new Date().toISOString(),
  };
  await syncDatabase.syncState.put(next);
  return next;
}

export interface EnqueueLocalMutationsOptions {
  uid: string;
  events: LocalMutationEvent[];
  database?: AcademicPlannerDatabase;
  syncDatabase?: AcademicPlannerSyncDatabase;
}

export async function enqueueLocalMutations({
  uid,
  events,
  database = db,
  syncDatabase = syncDb,
}: EnqueueLocalMutationsOptions): Promise<number> {
  if (!uid || events.length === 0) {
    return 0;
  }

  let queuedCount = 0;
  const nowIso = new Date().toISOString();

  for (const event of events) {
    const { table, recordId, action } = event;
    const opKey = makeOutboxKey(uid, table, recordId);

    if (action === 'delete') {
      if (table === 'settings') {
        continue;
      }
      const existing = await syncDatabase.outbox.get(opKey);
      const entry: OutboxEntry = {
        opKey,
        uid,
        table,
        recordId,
        action: 'delete',
        payload: null,
        localUpdatedAt: nowIso,
        queuedAt: existing?.queuedAt ?? nowIso,
        retryCount: 0,
        lastError: null,
      };
      await syncDatabase.outbox.put(entry);
      queuedCount += 1;
      continue;
    }

    const row = await database
      .table<Record<string, unknown>, string>(table)
      .get(recordId);
    if (!row) {
      continue;
    }

    const sanitized = sanitizeRecordForFirestore(row);
    const localUpdatedAt =
      typeof sanitized.updatedAt === 'string' && sanitized.updatedAt
        ? sanitized.updatedAt
        : nowIso;
    const existing = await syncDatabase.outbox.get(opKey);
    const entry: OutboxEntry = {
      opKey,
      uid,
      table,
      recordId,
      action: 'upsert',
      payload: sanitized,
      localUpdatedAt,
      queuedAt: existing?.queuedAt ?? nowIso,
      retryCount: 0,
      lastError: null,
    };
    await syncDatabase.outbox.put(entry);
    queuedCount += 1;
  }

  return queuedCount;
}

export interface RunTwoWaySyncOptions {
  uid: string;
  deviceId: string;
  database?: AcademicPlannerDatabase;
  syncDatabase?: AcademicPlannerSyncDatabase;
  remoteAdapter: SyncRemoteAdapter;
  getActiveUid: () => string | null;
}

export async function runTwoWaySync({
  uid,
  deviceId,
  database = db,
  syncDatabase = syncDb,
  remoteAdapter,
  getActiveUid,
}: RunTwoWaySyncOptions): Promise<SyncCycleResult> {
  if (activeSyncUids.has(uid)) {
    return {
      status: 'skipped_busy',
      pushedUpserts: 0,
      pushedDeletes: 0,
      pulledUpserts: 0,
      pulledDeletes: 0,
      autoAlignedSettings: false,
      conflictCount: 0,
      syncedAt: null,
      error: null,
    };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      status: 'offline',
      pushedUpserts: 0,
      pushedDeletes: 0,
      pulledUpserts: 0,
      pulledDeletes: 0,
      autoAlignedSettings: false,
      conflictCount: 0,
      syncedAt: null,
      error: null,
    };
  }

  activeSyncUids.add(uid);

  const updateStateOnFailure = async (mapped: MigrationErrorInfo): Promise<void> => {
    try {
      const current = await getOrInitSyncState(uid, deviceId, syncDatabase);
      await syncDatabase.syncState.put({
        ...current,
        lastErrorCode: mapped.code,
        lastErrorMessage: mapped.messageTh,
        updatedAt: new Date().toISOString(),
      });
    } catch {
      // Ignore secondary metadata write error.
    }
  };

  try {
    assertSyncUid(uid, getActiveUid);
    const currentState = await getOrInitSyncState(uid, deviceId, syncDatabase);

    const [localDataset, remoteCollections, baselines, outboxRows] =
      await Promise.all([
        readLocalDataset(database),
        remoteAdapter.fetchAllCollections(uid),
        syncDatabase.syncedBaselines.where('uid').equals(uid).toArray(),
        syncDatabase.outbox.where('uid').equals(uid).toArray(),
      ]);

    assertSyncUid(uid, getActiveUid);

    const baselineMap = new Map<string, SyncedBaselineRecord>();
    for (const base of baselines) {
      baselineMap.set(base.baselineKey, base);
    }

    const outboxMap = new Map<string, OutboxEntry>();
    for (const entry of outboxRows) {
      outboxMap.set(entry.opKey, entry);
    }

    const nowIso = new Date().toISOString();

    const pushUpserts: SyncRemoteWriteOperation[] = [];
    const pushTombstones: SyncRemoteWriteOperation[] = [];
    const pullUpserts: Array<{
      table: MigrationTableName;
      id: string;
      data: Record<string, unknown>;
    }> = [];
    const pullDeletes: Array<{ table: MigrationTableName; id: string }> = [];
    const detectedConflicts: SyncConflictRecord[] = [];
    const nextBaselines: SyncedBaselineRecord[] = [];
    const outboxKeysToClear: string[] = [];
    let autoAlignedSettings = false;

    for (const table of MIGRATION_TABLES) {
      const localRows = localDataset[table] as unknown as Array<
        Record<string, unknown>
      >;
      const localMap = new Map<string, Record<string, unknown>>();
      for (const row of localRows) {
        if (typeof row.id === 'string' && row.id) {
          localMap.set(row.id, sanitizeRecordForFirestore(row));
        }
      }

      const remoteMap = remoteCollections[table] ?? new Map();
      const allIds = new Set<string>(localMap.keys());
      for (const remoteId of remoteMap.keys()) {
        allIds.add(remoteId);
      }
      for (const base of baselines) {
        if (base.table === table) {
          allIds.add(base.recordId);
        }
      }
      for (const entry of outboxRows) {
        if (entry.table === table) {
          allIds.add(entry.recordId);
        }
      }

      for (const id of allIds) {
        const localActive = localMap.get(id) ?? null;
        const remoteRaw = remoteMap.get(id);
        const remoteDeleted = isRemoteTombstone(remoteRaw);
        const remoteActive =
          remoteRaw && !remoteDeleted ? stripInternalSyncFields(remoteRaw) : null;

        const baseKey = makeBaselineKey(uid, table, id);
        const baseline = baselineMap.get(baseKey);
        const baseSnap =
          baseline && !baseline.deleted && baseline.snapshot
            ? sanitizeRecordForFirestore(baseline.snapshot)
            : null;
        const opKey = makeOutboxKey(uid, table, id);
        const outbox = outboxMap.get(opKey);

        // Case 0: Neither active locally nor active remotely
        if (localActive === null && remoteActive === null) {
          if (remoteDeleted || (baseline && !baseline.deleted)) {
            nextBaselines.push({
              baselineKey: baseKey,
              uid,
              table,
              recordId: id,
              snapshot: null,
              deleted: true,
              updatedAt: nowIso,
              syncedAt: nowIso,
            });
          }
          if (outbox) {
            outboxKeysToClear.push(opKey);
          }
          continue;
        }

        // Case 1: Both active locally & remotely
        if (localActive !== null && remoteActive !== null) {
          if (areSerializedRecordsEqual(localActive, remoteActive)) {
            nextBaselines.push({
              baselineKey: baseKey,
              uid,
              table,
              recordId: id,
              snapshot: localActive,
              deleted: false,
              updatedAt:
                typeof localActive.updatedAt === 'string'
                  ? localActive.updatedAt
                  : nowIso,
              syncedAt: nowIso,
            });
            if (outbox) {
              outboxKeysToClear.push(opKey);
            }
            continue;
          }

          // Special safe handling for app-settings timestamp-only differences
          if (
            table === 'settings' &&
            areSemanticallyEqualSettings(localActive, remoteActive)
          ) {
            pullUpserts.push({ table, id, data: remoteActive });
            autoAlignedSettings = true;
            nextBaselines.push({
              baselineKey: baseKey,
              uid,
              table,
              recordId: id,
              snapshot: remoteActive,
              deleted: false,
              updatedAt:
                typeof remoteActive.updatedAt === 'string'
                  ? remoteActive.updatedAt
                  : nowIso,
              syncedAt: nowIso,
            });
            if (outbox) {
              outboxKeysToClear.push(opKey);
            }
            continue;
          }

          if (!baseSnap) {
            // Initial two-device discrepancy without prior common ancestor
            detectedConflicts.push({
              conflictKey: makeConflictKey(uid, table, id),
              uid,
              table,
              recordId: id,
              displayLabel: getRecordDisplayLabel(table, localActive),
              differingFields: getDifferingRecordFields(localActive, remoteActive),
              localRecord: localActive,
              remoteRecord: remoteActive,
              baseRecord: null,
              localDeleted: false,
              remoteDeleted: false,
              detectedAt: nowIso,
            });
            continue;
          }

          const localChanged = !areSerializedRecordsEqual(localActive, baseSnap);
          const remoteChanged = !areSerializedRecordsEqual(remoteActive, baseSnap);

          if (localChanged && !remoteChanged) {
            pushUpserts.push({ table, id, data: localActive });
            nextBaselines.push({
              baselineKey: baseKey,
              uid,
              table,
              recordId: id,
              snapshot: localActive,
              deleted: false,
              updatedAt:
                typeof localActive.updatedAt === 'string'
                  ? localActive.updatedAt
                  : nowIso,
              syncedAt: nowIso,
            });
            if (outbox) {
              outboxKeysToClear.push(opKey);
            }
          } else if (!localChanged && remoteChanged) {
            pullUpserts.push({ table, id, data: remoteActive });
            nextBaselines.push({
              baselineKey: baseKey,
              uid,
              table,
              recordId: id,
              snapshot: remoteActive,
              deleted: false,
              updatedAt:
                typeof remoteActive.updatedAt === 'string'
                  ? remoteActive.updatedAt
                  : nowIso,
              syncedAt: nowIso,
            });
            if (outbox) {
              outboxKeysToClear.push(opKey);
            }
          } else {
            // Concurrent edits on both devices -> Conflict!
            detectedConflicts.push({
              conflictKey: makeConflictKey(uid, table, id),
              uid,
              table,
              recordId: id,
              displayLabel: getRecordDisplayLabel(table, localActive),
              differingFields: getDifferingRecordFields(localActive, remoteActive),
              localRecord: localActive,
              remoteRecord: remoteActive,
              baseRecord: baseSnap,
              localDeleted: false,
              remoteDeleted: false,
              detectedAt: nowIso,
            });
          }
          continue;
        }

        // Case 2: Active locally, missing or tombstoned remotely
        if (localActive !== null && remoteActive === null) {
          if (remoteDeleted && table !== 'settings') {
            if (baseSnap) {
              const localChanged = !areSerializedRecordsEqual(localActive, baseSnap);
              if (!localChanged) {
                pullDeletes.push({ table, id });
                nextBaselines.push({
                  baselineKey: baseKey,
                  uid,
                  table,
                  recordId: id,
                  snapshot: null,
                  deleted: true,
                  updatedAt: nowIso,
                  syncedAt: nowIso,
                });
                if (outbox) {
                  outboxKeysToClear.push(opKey);
                }
              } else {
                detectedConflicts.push({
                  conflictKey: makeConflictKey(uid, table, id),
                  uid,
                  table,
                  recordId: id,
                  displayLabel: getRecordDisplayLabel(table, localActive),
                  differingFields: ['_deleted'],
                  localRecord: localActive,
                  remoteRecord: null,
                  baseRecord: baseSnap,
                  localDeleted: false,
                  remoteDeleted: true,
                  detectedAt: nowIso,
                });
              }
            } else if (baseline?.deleted && outbox?.action === 'upsert') {
              // Explicitly re-created locally after an earlier synced deletion
              pushUpserts.push({ table, id, data: localActive });
              nextBaselines.push({
                baselineKey: baseKey,
                uid,
                table,
                recordId: id,
                snapshot: localActive,
                deleted: false,
                updatedAt:
                  typeof localActive.updatedAt === 'string'
                    ? localActive.updatedAt
                    : nowIso,
                syncedAt: nowIso,
              });
              outboxKeysToClear.push(opKey);
            } else {
              detectedConflicts.push({
                conflictKey: makeConflictKey(uid, table, id),
                uid,
                table,
                recordId: id,
                displayLabel: getRecordDisplayLabel(table, localActive),
                differingFields: ['_deleted'],
                localRecord: localActive,
                remoteRecord: null,
                baseRecord: null,
                localDeleted: false,
                remoteDeleted: true,
                detectedAt: nowIso,
              });
            }
            continue;
          }

          // Never existed remotely yet (or settings recovery): push local to cloud
          pushUpserts.push({ table, id, data: localActive });
          nextBaselines.push({
            baselineKey: baseKey,
            uid,
            table,
            recordId: id,
            snapshot: localActive,
            deleted: false,
            updatedAt:
              typeof localActive.updatedAt === 'string'
                ? localActive.updatedAt
                : nowIso,
            syncedAt: nowIso,
          });
          if (outbox) {
            outboxKeysToClear.push(opKey);
          }
          continue;
        }

        // Case 3: Deleted/missing locally, active remotely
        if (localActive === null && remoteActive !== null) {
          if (baseSnap && table !== 'settings') {
            const remoteChanged = !areSerializedRecordsEqual(remoteActive, baseSnap);
            if (!remoteChanged) {
              // Local deleted cleanly -> push tombstone to Firestore
              pushTombstones.push({
                table,
                id,
                data: createTombstonePayload(id, nowIso, deviceId),
              });
              nextBaselines.push({
                baselineKey: baseKey,
                uid,
                table,
                recordId: id,
                snapshot: null,
                deleted: true,
                updatedAt: nowIso,
                syncedAt: nowIso,
              });
              if (outbox) {
                outboxKeysToClear.push(opKey);
              }
            } else {
              // Local deleted vs Remote edited -> Conflict!
              detectedConflicts.push({
                conflictKey: makeConflictKey(uid, table, id),
                uid,
                table,
                recordId: id,
                displayLabel: getRecordDisplayLabel(table, remoteActive),
                differingFields: ['_deleted'],
                localRecord: null,
                remoteRecord: remoteActive,
                baseRecord: baseSnap,
                localDeleted: true,
                remoteDeleted: false,
                detectedAt: nowIso,
              });
            }
          } else if (outbox?.action === 'delete' && table !== 'settings') {
            // Created and deleted locally offline while remote already had same ID
            detectedConflicts.push({
              conflictKey: makeConflictKey(uid, table, id),
              uid,
              table,
              recordId: id,
              displayLabel: getRecordDisplayLabel(table, remoteActive),
              differingFields: ['_deleted'],
              localRecord: null,
              remoteRecord: remoteActive,
              baseRecord: null,
              localDeleted: true,
              remoteDeleted: false,
              detectedAt: nowIso,
            });
          } else {
            // New remote record (or app-settings recovery) -> pull into local Dexie
            pullUpserts.push({ table, id, data: remoteActive });
            nextBaselines.push({
              baselineKey: baseKey,
              uid,
              table,
              recordId: id,
              snapshot: remoteActive,
              deleted: false,
              updatedAt:
                typeof remoteActive.updatedAt === 'string'
                  ? remoteActive.updatedAt
                  : nowIso,
              syncedAt: nowIso,
            });
            if (outbox) {
              outboxKeysToClear.push(opKey);
            }
          }
        }
      }
    }

    // Order deletes child -> parent so relational order stays clean
    const tombstoneOrderIndex = new Map<MigrationTableName, number>();
    SYNC_DELETE_TABLE_ORDER.forEach((t, idx) => tombstoneOrderIndex.set(t, idx));

    pushTombstones.sort(
      (a, b) =>
        (tombstoneOrderIndex.get(a.table) ?? 99) -
        (tombstoneOrderIndex.get(b.table) ?? 99),
    );
    pullDeletes.sort(
      (a, b) =>
        (tombstoneOrderIndex.get(a.table) ?? 99) -
        (tombstoneOrderIndex.get(b.table) ?? 99),
    );

    // Push Phase (upserts parent -> child, then tombstones child -> parent)
    const allPushOperations = [...pushUpserts, ...pushTombstones];
    if (allPushOperations.length > 0) {
      assertSyncUid(uid, getActiveUid);
      await remoteAdapter.commitWrites(uid, allPushOperations);
    }

    // Pull Phase inside a remote-marked transaction to prevent echo loops
    if (pullUpserts.length > 0 || pullDeletes.length > 0) {
      assertSyncUid(uid, getActiveUid);
      const allStores = [
        database.semesters,
        database.subjects,
        database.projects,
        database.milestones,
        database.tasks,
        database.subtasks,
        database.settings,
      ];
      await database.transaction('rw', allStores, async (tx) => {
        markRemoteSyncTransaction(tx);
        for (const item of pullUpserts) {
          await database
            .table<Record<string, unknown>, string>(item.table)
            .put(item.data);
        }
        for (const item of pullDeletes) {
          await database
            .table<Record<string, unknown>, string>(item.table)
            .delete(item.id);
        }
      });
    }

    // Persist baselines, outbox cleanup, and conflicts atomically in syncDatabase
    const syncedAt = new Date().toISOString();
    await syncDatabase.transaction(
      'rw',
      [
        syncDatabase.syncedBaselines,
        syncDatabase.outbox,
        syncDatabase.conflicts,
        syncDatabase.syncState,
      ],
      async () => {
        if (nextBaselines.length > 0) {
          await syncDatabase.syncedBaselines.bulkPut(nextBaselines);
        }
        if (outboxKeysToClear.length > 0) {
          await syncDatabase.outbox.bulkDelete(outboxKeysToClear);
        }

        const existingConflicts = await syncDatabase.conflicts
          .where('uid')
          .equals(uid)
          .primaryKeys();
        if (existingConflicts.length > 0) {
          await syncDatabase.conflicts.bulkDelete(existingConflicts);
        }
        if (detectedConflicts.length > 0) {
          await syncDatabase.conflicts.bulkPut(detectedConflicts);
        }

        await syncDatabase.syncState.put({
          ...currentState,
          deviceId,
          lastSyncedAt: syncedAt,
          lastPushAt:
            allPushOperations.length > 0 ? syncedAt : currentState.lastPushAt,
          lastPullAt:
            pullUpserts.length > 0 || pullDeletes.length > 0
              ? syncedAt
              : currentState.lastPullAt,
          lastErrorCode: null,
          lastErrorMessage: null,
          updatedAt: syncedAt,
        });
      },
    );

    return {
      status: detectedConflicts.length > 0 ? 'conflict' : 'synced',
      pushedUpserts: pushUpserts.length,
      pushedDeletes: pushTombstones.length,
      pulledUpserts: pullUpserts.length,
      pulledDeletes: pullDeletes.length,
      autoAlignedSettings,
      conflictCount: detectedConflicts.length,
      syncedAt,
      error: null,
    };
  } catch (err) {
    const mapped = mapMigrationError(err);
    await updateStateOnFailure(mapped);
    const interrupted =
      mapped.category === 'unauthenticated' ||
      mapped.category === 'auth_changed' ||
      mapped.retryable;

    return {
      status: interrupted ? 'interrupted' : 'error',
      pushedUpserts: 0,
      pushedDeletes: 0,
      pulledUpserts: 0,
      pulledDeletes: 0,
      autoAlignedSettings: false,
      conflictCount: 0,
      syncedAt: null,
      error: mapped,
    };
  } finally {
    activeSyncUids.delete(uid);
  }
}

export interface ResolveSyncConflictOptions {
  uid: string;
  deviceId: string;
  conflictKey: string;
  choice: ConflictResolutionChoice;
  database?: AcademicPlannerDatabase;
  syncDatabase?: AcademicPlannerSyncDatabase;
  remoteAdapter: SyncRemoteAdapter;
  getActiveUid: () => string | null;
}

export async function resolveSyncConflict({
  uid,
  deviceId,
  conflictKey,
  choice,
  database = db,
  syncDatabase = syncDb,
  remoteAdapter,
  getActiveUid,
}: ResolveSyncConflictOptions): Promise<void> {
  assertSyncUid(uid, getActiveUid);

  const conflict = await syncDatabase.conflicts.get(conflictKey);
  if (!conflict || conflict.uid !== uid) {
    return;
  }

  const nowIso = new Date().toISOString();
  const baseKey = makeBaselineKey(uid, conflict.table, conflict.recordId);
  const opKey = makeOutboxKey(uid, conflict.table, conflict.recordId);

  let nextBaseline: SyncedBaselineRecord;

  if (choice === 'keep_local') {
    if (conflict.localDeleted) {
      await remoteAdapter.commitWrites(uid, [
        {
          table: conflict.table,
          id: conflict.recordId,
          data: createTombstonePayload(conflict.recordId, nowIso, deviceId),
        },
      ]);
      nextBaseline = {
        baselineKey: baseKey,
        uid,
        table: conflict.table,
        recordId: conflict.recordId,
        snapshot: null,
        deleted: true,
        updatedAt: nowIso,
        syncedAt: nowIso,
      };
    } else {
      const freshLocal = await database
        .table<Record<string, unknown>, string>(conflict.table)
        .get(conflict.recordId);
      const chosenLocal = sanitizeRecordForFirestore(
        freshLocal ?? conflict.localRecord ?? {},
      );
      await remoteAdapter.commitWrites(uid, [
        {
          table: conflict.table,
          id: conflict.recordId,
          data: chosenLocal,
        },
      ]);
      nextBaseline = {
        baselineKey: baseKey,
        uid,
        table: conflict.table,
        recordId: conflict.recordId,
        snapshot: chosenLocal,
        deleted: false,
        updatedAt:
          typeof chosenLocal.updatedAt === 'string'
            ? chosenLocal.updatedAt
            : nowIso,
        syncedAt: nowIso,
      };
    }
  } else {
    // keep_remote -> apply remote state into local AcademicPlannerDB without echo loop
    const allStores = [
      database.semesters,
      database.subjects,
      database.projects,
      database.milestones,
      database.tasks,
      database.subtasks,
      database.settings,
    ];

    if (conflict.remoteDeleted && conflict.table !== 'settings') {
      await database.transaction('rw', allStores, async (tx) => {
        markRemoteSyncTransaction(tx);
        await database
          .table<Record<string, unknown>, string>(conflict.table)
          .delete(conflict.recordId);
      });
      nextBaseline = {
        baselineKey: baseKey,
        uid,
        table: conflict.table,
        recordId: conflict.recordId,
        snapshot: null,
        deleted: true,
        updatedAt: nowIso,
        syncedAt: nowIso,
      };
    } else {
      const remoteSnap = sanitizeRecordForFirestore(
        conflict.remoteRecord ?? conflict.localRecord ?? {},
      );
      await database.transaction('rw', allStores, async (tx) => {
        markRemoteSyncTransaction(tx);
        await database
          .table<Record<string, unknown>, string>(conflict.table)
          .put(remoteSnap);
      });
      nextBaseline = {
        baselineKey: baseKey,
        uid,
        table: conflict.table,
        recordId: conflict.recordId,
        snapshot: remoteSnap,
        deleted: false,
        updatedAt:
          typeof remoteSnap.updatedAt === 'string'
            ? remoteSnap.updatedAt
            : nowIso,
        syncedAt: nowIso,
      };
    }
  }

  const state = await getOrInitSyncState(uid, deviceId, syncDatabase);
  await syncDatabase.transaction(
    'rw',
    [
      syncDatabase.syncedBaselines,
      syncDatabase.outbox,
      syncDatabase.conflicts,
      syncDatabase.syncState,
    ],
    async () => {
      await syncDatabase.syncedBaselines.put(nextBaseline);
      await syncDatabase.conflicts.delete(conflictKey);
      await syncDatabase.outbox.delete(opKey);
      await syncDatabase.syncState.put({
        ...state,
        lastSyncedAt: nowIso,
        lastErrorCode: null,
        lastErrorMessage: null,
        updatedAt: nowIso,
      });
    },
  );
}
