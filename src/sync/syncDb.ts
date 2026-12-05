import Dexie, { type EntityTable } from 'dexie';
import type { MigrationTableName } from '@/migration';
import type {
  OutboxEntry,
  SyncConflictRecord,
  SyncedBaselineRecord,
  SyncStateRecord,
} from './types';

export const SYNC_DATABASE_NAME = 'AcademicPlannerSyncDB';
const DEVICE_ID_STORAGE_KEY = 'academic_planner_device_id';

let fallbackDeviceId: string | null = null;

export class AcademicPlannerSyncDatabase extends Dexie {
  declare syncState: EntityTable<SyncStateRecord, 'uid'>;
  declare outbox: EntityTable<OutboxEntry, 'opKey'>;
  declare syncedBaselines: EntityTable<SyncedBaselineRecord, 'baselineKey'>;
  declare conflicts: EntityTable<SyncConflictRecord, 'conflictKey'>;

  constructor(name: string = SYNC_DATABASE_NAME) {
    super(name);

    this.version(1).stores({
      syncState: 'uid',
      outbox: 'opKey, uid, [uid+table], queuedAt',
      syncedBaselines: 'baselineKey, uid, [uid+table]',
      conflicts: 'conflictKey, uid, [uid+table], detectedAt',
    });
  }
}

export const syncDb = new AcademicPlannerSyncDatabase();

export function makeOutboxKey(
  uid: string,
  table: MigrationTableName,
  recordId: string,
): string {
  return `${uid}:${table}:${recordId}`;
}

export function makeBaselineKey(
  uid: string,
  table: MigrationTableName,
  recordId: string,
): string {
  return `${uid}:${table}:${recordId}`;
}

export function makeConflictKey(
  uid: string,
  table: MigrationTableName,
  recordId: string,
): string {
  return `${uid}:${table}:${recordId}`;
}

function generateDeviceId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `dev-${crypto.randomUUID()}`;
  }
  return `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getOrCreateDeviceId(): string {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
      if (existing && existing.trim().length > 0) {
        return existing.trim();
      }
      const nextId = generateDeviceId();
      window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, nextId);
      return nextId;
    }
  } catch {
    // Ignore storage restrictions (e.g., Safari Private Mode).
  }

  if (!fallbackDeviceId) {
    fallbackDeviceId = generateDeviceId();
  }
  return fallbackDeviceId;
}
