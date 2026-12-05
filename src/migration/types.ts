import type {
  AppSettings,
  Milestone,
  Project,
  Semester,
  Subject,
  Subtask,
  Task,
} from '@/types';

export const MIGRATION_TABLES = [
  'semesters',
  'subjects',
  'projects',
  'milestones',
  'tasks',
  'subtasks',
  'settings',
] as const;

export type MigrationTableName = (typeof MIGRATION_TABLES)[number];

export const MIGRATION_TABLE_LABELS_TH: Record<MigrationTableName, string> = {
  semesters: 'ภาคการศึกษา',
  subjects: 'รายวิชา',
  projects: 'โปรเจกต์',
  milestones: 'ไมล์สโตน',
  tasks: 'งาน',
  subtasks: 'งานย่อย',
  settings: 'การตั้งค่าระบบ',
};

export const MIGRATION_BATCH_SIZE = 400;

export type TableCounts = Record<MigrationTableName, number>;

export interface LocalDatasetSnapshot {
  semesters: Semester[];
  subjects: Subject[];
  projects: Project[];
  milestones: Milestone[];
  tasks: Task[];
  subtasks: Subtask[];
  settings: AppSettings[];
}

export type ValidationIssueCode =
  | 'INVALID_RECORD'
  | 'MISSING_ID'
  | 'INVALID_DOCUMENT_ID'
  | 'DUPLICATE_ID'
  | 'INVALID_STRUCTURE'
  | 'INVALID_REFERENCE'
  | 'INVALID_SETTINGS_ID';

export interface ValidationIssue {
  table: MigrationTableName;
  recordId?: string;
  field?: string;
  code: ValidationIssueCode;
  messageTh: string;
}

export interface LocalValidationResult {
  valid: boolean;
  counts: TableCounts;
  totalRecords: number;
  issues: ValidationIssue[];
}

export interface ConflictRecordDetail {
  table: MigrationTableName;
  recordId: string;
  displayLabel: string;
  differingFields: string[];
  localRecord: Record<string, unknown>;
  remoteRecord: Record<string, unknown>;
}

export interface TablePreviewSummary {
  table: MigrationTableName;
  localCount: number;
  remoteCount: number;
  newUploadCount: number;
  matchingCount: number;
  conflictCount: number;
}

export interface MigrationWriteOperation {
  table: MigrationTableName;
  id: string;
  data: Record<string, unknown>;
}

export type MigrationRunStatus =
  | 'pending'
  | 'validating'
  | 'uploading'
  | 'interrupted'
  | 'verifying'
  | 'completed'
  | 'completed_with_errors'
  | 'failed'
  | 'conflict';

export interface MigrationCheckpoint {
  table: MigrationTableName;
  lastDocumentId: string;
  batchIndex: number;
  totalBatches: number;
  updatedAt: string;
}

export interface MigrationRunMetadata {
  migrationId: string;
  uid: string;
  status: MigrationRunStatus;
  startedAt: string;
  updatedAt: string;
  completedAt: string | null;
  schemaVersion: number;
  perTableLocalCounts: TableCounts;
  uploadedCounts: TableCounts;
  skippedMatchingCounts: TableCounts;
  conflictCounts: TableCounts;
  failedCounts: TableCounts;
  verifiedCounts: TableCounts;
  lastCheckpoint: MigrationCheckpoint | null;
  errorCode: string | null;
  errorMessage: string | null;
}

export interface MigrationPreview {
  uid: string;
  validation: LocalValidationResult;
  perTable: Record<MigrationTableName, TablePreviewSummary>;
  totalLocalRecords: number;
  totalRemoteRecords: number;
  totalNewUploads: number;
  totalMatching: number;
  totalConflicts: number;
  conflicts: ConflictRecordDetail[];
  operationsToUpload: MigrationWriteOperation[];
  previousRuns: MigrationRunMetadata[];
  checkedAt: string;
}

export type MigrationErrorCategory =
  | 'network'
  | 'permission_denied'
  | 'unauthenticated'
  | 'auth_changed'
  | 'quota_exceeded'
  | 'duplicate_run'
  | 'validation_failed'
  | 'conflict'
  | 'verification_failed'
  | 'unconfigured'
  | 'unknown';

export interface MigrationErrorInfo {
  category: MigrationErrorCategory;
  code: string;
  messageTh: string;
  retryable: boolean;
}

export interface MigrationProgressEvent {
  status: MigrationRunStatus;
  currentTable: MigrationTableName | null;
  uploadedRecords: number;
  totalToUpload: number;
  currentBatch: number;
  totalBatches: number;
  percent: number;
}

export interface VerificationMismatch {
  table: MigrationTableName;
  recordId: string;
  reason: 'missing' | 'field_mismatch' | 'relationship_mismatch';
  differingFields: string[];
  messageTh: string;
}

export interface VerificationTableReport {
  table: MigrationTableName;
  expectedCount: number;
  remoteTotalCount: number;
  verifiedCount: number;
  missingCount: number;
  mismatchCount: number;
}

export interface VerificationReport {
  verified: boolean;
  checkedAt: string;
  totalExpected: number;
  totalVerified: number;
  perTable: Record<MigrationTableName, VerificationTableReport>;
  mismatches: VerificationMismatch[];
}

export interface FailedMigrationRecord {
  table: MigrationTableName;
  recordId: string;
  reasonTh: string;
}

export interface MigrationExecutionResult {
  migrationId: string;
  uid: string;
  status: MigrationRunStatus;
  startedAt: string;
  updatedAt: string;
  completedAt: string | null;
  validation: LocalValidationResult;
  perTableLocalCounts: TableCounts;
  uploadedCounts: TableCounts;
  skippedMatchingCounts: TableCounts;
  conflictCounts: TableCounts;
  failedCounts: TableCounts;
  conflicts: ConflictRecordDetail[];
  failedRecords: FailedMigrationRecord[];
  verification: VerificationReport | null;
  lastCheckpoint: MigrationCheckpoint | null;
  error: MigrationErrorInfo | null;
  metadataSaved: boolean;
}

export interface MigrationRemoteStore {
  fetchCollection: (
    uid: string,
    table: MigrationTableName,
  ) => Promise<Map<string, Record<string, unknown>>>;
  commitBatch: (
    uid: string,
    operations: MigrationWriteOperation[],
  ) => Promise<void>;
  saveMigrationRun: (uid: string, run: MigrationRunMetadata) => Promise<void>;
  listMigrationRuns: (uid: string) => Promise<MigrationRunMetadata[]>;
}
