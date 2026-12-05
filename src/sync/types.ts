import type {
  MigrationErrorInfo,
  MigrationTableName,
} from '@/migration';

export const SYNC_DELETE_TABLE_ORDER: readonly MigrationTableName[] = [
  'subtasks',
  'tasks',
  'milestones',
  'projects',
  'subjects',
  'semesters',
];

export type SyncStatus =
  | 'disabled'
  | 'idle'
  | 'syncing'
  | 'synced'
  | 'offline_pending'
  | 'conflict'
  | 'error';

export interface SyncStateRecord {
  uid: string;
  enabled: boolean;
  deviceId: string;
  lastSyncedAt: string | null;
  lastPushAt: string | null;
  lastPullAt: string | null;
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
  updatedAt: string;
}

export interface OutboxEntry {
  opKey: string;
  uid: string;
  table: MigrationTableName;
  recordId: string;
  action: 'upsert' | 'delete';
  payload: Record<string, unknown> | null;
  localUpdatedAt: string;
  queuedAt: string;
  retryCount: number;
  lastError: string | null;
}

export interface SyncedBaselineRecord {
  baselineKey: string;
  uid: string;
  table: MigrationTableName;
  recordId: string;
  snapshot: Record<string, unknown> | null;
  deleted: boolean;
  updatedAt: string;
  syncedAt: string;
}

export interface SyncConflictRecord {
  conflictKey: string;
  uid: string;
  table: MigrationTableName;
  recordId: string;
  displayLabel: string;
  differingFields: string[];
  localRecord: Record<string, unknown> | null;
  remoteRecord: Record<string, unknown> | null;
  baseRecord: Record<string, unknown> | null;
  localDeleted: boolean;
  remoteDeleted: boolean;
  detectedAt: string;
}

export type ConflictResolutionChoice = 'keep_local' | 'keep_remote';

export interface SyncRemoteWriteOperation {
  table: MigrationTableName;
  id: string;
  data: Record<string, unknown>;
}

export type SyncRemoteCollections = Record<
  MigrationTableName,
  Map<string, Record<string, unknown>>
>;

export interface SyncRemoteAdapter {
  fetchAllCollections: (uid: string) => Promise<SyncRemoteCollections>;
  commitWrites: (
    uid: string,
    operations: SyncRemoteWriteOperation[],
  ) => Promise<void>;
  subscribeAllCollections: (
    uid: string,
    onRemoteChange: (table: MigrationTableName) => void,
    onError: (error: unknown) => void,
  ) => () => void;
}

export interface SyncCycleResult {
  status:
    | 'synced'
    | 'conflict'
    | 'skipped_busy'
    | 'offline'
    | 'interrupted'
    | 'error';
  pushedUpserts: number;
  pushedDeletes: number;
  pulledUpserts: number;
  pulledDeletes: number;
  autoAlignedSettings: boolean;
  conflictCount: number;
  syncedAt: string | null;
  error: MigrationErrorInfo | null;
}
