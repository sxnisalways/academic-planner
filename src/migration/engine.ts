import { DATABASE_SCHEMA_VERSION, type AcademicPlannerDatabase } from '@/database';
import { createMigrationError, mapMigrationError } from './errors';
import {
  areSerializedRecordsEqual,
  createEmptyTableCounts,
  getDifferingRecordFields,
  getRecordDisplayLabel,
  RELATIONSHIP_FIELDS_BY_TABLE,
  sanitizeRecordForFirestore,
  sumTableCounts,
} from './serialization';
import {
  MIGRATION_BATCH_SIZE,
  MIGRATION_TABLE_LABELS_TH,
  MIGRATION_TABLES,
  type ConflictRecordDetail,
  type FailedMigrationRecord,
  type LocalDatasetSnapshot,
  type LocalValidationResult,
  type MigrationCheckpoint,
  type MigrationErrorInfo,
  type MigrationExecutionResult,
  type MigrationPreview,
  type MigrationProgressEvent,
  type MigrationRemoteStore,
  type MigrationRunMetadata,
  type MigrationRunStatus,
  type MigrationTableName,
  type MigrationWriteOperation,
  type TableCounts,
  type TablePreviewSummary,
  type VerificationMismatch,
  type VerificationReport,
  type VerificationTableReport,
} from './types';
import { readLocalDataset, validateLocalDataset } from './validation';

let migrationInFlight = false;

export function isMigrationInFlight(): boolean {
  return migrationInFlight;
}

export function resetMigrationLockForTests(): void {
  migrationInFlight = false;
}

export function generateMigrationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `mig-${crypto.randomUUID()}`;
  }
  return `mig-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function assertActiveUid(
  expectedUid: string,
  getActiveUid: () => string | null,
): void {
  const activeUid = getActiveUid();
  if (!activeUid) {
    throw createMigrationError(
      'unauthenticated',
      'auth/signed-out-during-migration',
      'คุณได้ออกจากระบบระหว่างดำเนินการ ระบบหยุดการย้ายข้อมูลทันทีอย่างปลอดภัย กรุณาเข้าสู่ระบบบัญชีเดิมอีกครั้งเพื่อดำเนินการต่อ',
      false,
    );
  }
  if (activeUid !== expectedUid) {
    throw createMigrationError(
      'auth_changed',
      'auth/uid-mismatch',
      'บัญชีผู้ใช้ที่เข้าสู่ระบบเปลี่ยนแปลงระหว่างดำเนินการ ระบบหยุดการย้ายข้อมูลทันทีเพื่อป้องกันข้อมูลปะปนข้ามบัญชี',
      false,
    );
  }
}

interface RemoteClassification {
  perTable: Record<MigrationTableName, TablePreviewSummary>;
  totalRemoteRecords: number;
  operationsToUpload: MigrationWriteOperation[];
  conflicts: ConflictRecordDetail[];
  skippedMatchingCounts: TableCounts;
  conflictCounts: TableCounts;
}

async function classifyDatasetAgainstRemote(
  uid: string,
  dataset: LocalDatasetSnapshot,
  remoteStore: MigrationRemoteStore,
  getActiveUid: () => string | null,
): Promise<RemoteClassification> {
  const perTable = {} as Record<MigrationTableName, TablePreviewSummary>;
  const operationsToUpload: MigrationWriteOperation[] = [];
  const conflicts: ConflictRecordDetail[] = [];
  const skippedMatchingCounts = createEmptyTableCounts();
  const conflictCounts = createEmptyTableCounts();
  let totalRemoteRecords = 0;

  for (const table of MIGRATION_TABLES) {
    assertActiveUid(uid, getActiveUid);
    const remoteMap = await remoteStore.fetchCollection(uid, table);
    const localRows = dataset[table] as unknown as Array<Record<string, unknown>>;

    totalRemoteRecords += remoteMap.size;

    let newUploadCount = 0;
    let matchingCount = 0;
    let conflictCount = 0;

    for (const rawRow of localRows) {
      const id = String(rawRow.id);
      const localSanitized = sanitizeRecordForFirestore(rawRow);
      const remoteRecord = remoteMap.get(id);

      if (!remoteRecord) {
        newUploadCount += 1;
        operationsToUpload.push({
          table,
          id,
          data: localSanitized,
        });
        continue;
      }

      const remoteSanitized = sanitizeRecordForFirestore(remoteRecord);
      if (areSerializedRecordsEqual(localSanitized, remoteSanitized)) {
        matchingCount += 1;
        continue;
      }

      conflictCount += 1;
      conflicts.push({
        table,
        recordId: id,
        displayLabel: getRecordDisplayLabel(table, localSanitized),
        differingFields: getDifferingRecordFields(localSanitized, remoteSanitized),
        localRecord: localSanitized,
        remoteRecord: remoteSanitized,
      });
    }

    skippedMatchingCounts[table] = matchingCount;
    conflictCounts[table] = conflictCount;

    perTable[table] = {
      table,
      localCount: localRows.length,
      remoteCount: remoteMap.size,
      newUploadCount,
      matchingCount,
      conflictCount,
    };
  }

  return {
    perTable,
    totalRemoteRecords,
    operationsToUpload,
    conflicts,
    skippedMatchingCounts,
    conflictCounts,
  };
}

export interface BuildMigrationPreviewOptions {
  uid: string;
  database?: AcademicPlannerDatabase;
  remoteStore: MigrationRemoteStore;
  getActiveUid: () => string | null;
}

export async function buildMigrationPreview({
  uid,
  database,
  remoteStore,
  getActiveUid,
}: BuildMigrationPreviewOptions): Promise<MigrationPreview> {
  assertActiveUid(uid, getActiveUid);

  const dataset = await readLocalDataset(database);
  const validation = validateLocalDataset(dataset);
  const checkedAt = new Date().toISOString();

  if (!validation.valid) {
    const emptyPerTable = {} as Record<MigrationTableName, TablePreviewSummary>;
    for (const table of MIGRATION_TABLES) {
      emptyPerTable[table] = {
        table,
        localCount: validation.counts[table],
        remoteCount: 0,
        newUploadCount: 0,
        matchingCount: 0,
        conflictCount: 0,
      };
    }

    return {
      uid,
      validation,
      perTable: emptyPerTable,
      totalLocalRecords: validation.totalRecords,
      totalRemoteRecords: 0,
      totalNewUploads: 0,
      totalMatching: 0,
      totalConflicts: 0,
      conflicts: [],
      operationsToUpload: [],
      previousRuns: [],
      checkedAt,
    };
  }

  const classified = await classifyDatasetAgainstRemote(
    uid,
    dataset,
    remoteStore,
    getActiveUid,
  );

  assertActiveUid(uid, getActiveUid);
  const previousRuns = await remoteStore.listMigrationRuns(uid);

  return {
    uid,
    validation,
    perTable: classified.perTable,
    totalLocalRecords: validation.totalRecords,
    totalRemoteRecords: classified.totalRemoteRecords,
    totalNewUploads: classified.operationsToUpload.length,
    totalMatching: sumTableCounts(classified.skippedMatchingCounts),
    totalConflicts: classified.conflicts.length,
    conflicts: classified.conflicts,
    operationsToUpload: classified.operationsToUpload,
    previousRuns,
    checkedAt,
  };
}

export interface VerifyRemoteDatasetOptions {
  uid: string;
  dataset: LocalDatasetSnapshot;
  remoteStore: MigrationRemoteStore;
  getActiveUid: () => string | null;
}

export async function verifyRemoteDataset({
  uid,
  dataset,
  remoteStore,
  getActiveUid,
}: VerifyRemoteDatasetOptions): Promise<VerificationReport> {
  const perTable = {} as Record<MigrationTableName, VerificationTableReport>;
  const mismatches: VerificationMismatch[] = [];
  let totalExpected = 0;
  let totalVerified = 0;

  for (const table of MIGRATION_TABLES) {
    assertActiveUid(uid, getActiveUid);
    const remoteMap = await remoteStore.fetchCollection(uid, table);
    const localRows = dataset[table] as unknown as Array<Record<string, unknown>>;
    const tableLabel = MIGRATION_TABLE_LABELS_TH[table];
    const relationFields = RELATIONSHIP_FIELDS_BY_TABLE[table];

    let verifiedCount = 0;
    let missingCount = 0;
    let mismatchCount = 0;

    for (const rawRow of localRows) {
      const id = String(rawRow.id);
      const localSanitized = sanitizeRecordForFirestore(rawRow);
      const remoteRecord = remoteMap.get(id);

      if (!remoteRecord) {
        missingCount += 1;
        mismatches.push({
          table,
          recordId: id,
          reason: 'missing',
          differingFields: [],
          messageTh: `ไม่พบข้อมูล "${id}" ในตาราง${tableLabel} (${table}) บน Firestore`,
        });
        continue;
      }

      const remoteSanitized = sanitizeRecordForFirestore(remoteRecord);
      const differingFields = getDifferingRecordFields(
        localSanitized,
        remoteSanitized,
      );

      if (differingFields.length > 0) {
        mismatchCount += 1;
        const hasRelationshipDiff = differingFields.some((field) =>
          relationFields.includes(field),
        );
        mismatches.push({
          table,
          recordId: id,
          reason: hasRelationshipDiff ? 'relationship_mismatch' : 'field_mismatch',
          differingFields,
          messageTh: hasRelationshipDiff
            ? `ความสัมพันธ์ของรายการ "${id}" ในตาราง${tableLabel} (${table}) บน Firestore ไม่ตรงกับข้อมูลในเครื่อง (${differingFields.join(', ')})`
            : `ข้อมูลของรายการ "${id}" ในตาราง${tableLabel} (${table}) บน Firestore ไม่ตรงกับข้อมูลในเครื่อง (${differingFields.join(', ')})`,
        });
        continue;
      }

      verifiedCount += 1;
    }

    totalExpected += localRows.length;
    totalVerified += verifiedCount;

    perTable[table] = {
      table,
      expectedCount: localRows.length,
      remoteTotalCount: remoteMap.size,
      verifiedCount,
      missingCount,
      mismatchCount,
    };
  }

  const verified =
    mismatches.length === 0 &&
    MIGRATION_TABLES.every(
      (table) => perTable[table].verifiedCount === perTable[table].expectedCount,
    );

  return {
    verified,
    checkedAt: new Date().toISOString(),
    totalExpected,
    totalVerified,
    perTable,
    mismatches,
  };
}

export interface ExecuteInitialMigrationOptions {
  uid: string;
  database?: AcademicPlannerDatabase;
  remoteStore: MigrationRemoteStore;
  getActiveUid: () => string | null;
  onProgress?: (event: MigrationProgressEvent) => void;
  batchSize?: number;
}

function buildEmptyValidation(counts: TableCounts): LocalValidationResult {
  return {
    valid: false,
    counts,
    totalRecords: sumTableCounts(counts),
    issues: [],
  };
}

function chunkOperations(
  operations: MigrationWriteOperation[],
  batchSize: number,
): MigrationWriteOperation[][] {
  const chunks: MigrationWriteOperation[][] = [];
  for (let i = 0; i < operations.length; i += batchSize) {
    chunks.push(operations.slice(i, i + batchSize));
  }
  return chunks;
}

export async function executeInitialMigration({
  uid,
  database,
  remoteStore,
  getActiveUid,
  onProgress,
  batchSize = MIGRATION_BATCH_SIZE,
}: ExecuteInitialMigrationOptions): Promise<MigrationExecutionResult> {
  const migrationId = generateMigrationId();
  const startedAt = new Date().toISOString();

  if (migrationInFlight) {
    const duplicateError = createMigrationError(
      'duplicate_run',
      'migration/already-in-progress',
      'กำลังดำเนินการย้ายข้อมูลอยู่แล้ว กรุณารอให้รอบปัจจุบันเสร็จสิ้นก่อนเริ่มใหม่',
      false,
    );
    const emptyCounts = createEmptyTableCounts();
    return {
      migrationId,
      uid,
      status: 'failed',
      startedAt,
      updatedAt: startedAt,
      completedAt: null,
      validation: buildEmptyValidation(emptyCounts),
      perTableLocalCounts: emptyCounts,
      uploadedCounts: createEmptyTableCounts(),
      skippedMatchingCounts: createEmptyTableCounts(),
      conflictCounts: createEmptyTableCounts(),
      failedCounts: createEmptyTableCounts(),
      conflicts: [],
      failedRecords: [],
      verification: null,
      lastCheckpoint: null,
      error: duplicateError,
      metadataSaved: false,
    };
  }

  migrationInFlight = true;

  const effectiveBatchSize = Math.min(
    Math.max(1, Math.floor(batchSize)),
    MIGRATION_BATCH_SIZE,
  );

  let validation: LocalValidationResult = buildEmptyValidation(
    createEmptyTableCounts(),
  );
  let perTableLocalCounts = createEmptyTableCounts();
  const uploadedCounts = createEmptyTableCounts();
  let skippedMatchingCounts = createEmptyTableCounts();
  let conflictCounts = createEmptyTableCounts();
  const failedCounts = createEmptyTableCounts();
  const verifiedCounts = createEmptyTableCounts();
  let conflicts: ConflictRecordDetail[] = [];
  const failedRecords: FailedMigrationRecord[] = [];
  let verification: VerificationReport | null = null;
  let lastCheckpoint: MigrationCheckpoint | null = null;

  const persistMetadataBestEffort = async (
    status: MigrationRunStatus,
    errorInfo: MigrationErrorInfo | null,
    completedAt: string | null,
  ): Promise<boolean> => {
    const activeUid = getActiveUid();
    if (!activeUid || activeUid !== uid) {
      return false;
    }
    if (
      errorInfo?.category === 'permission_denied' ||
      errorInfo?.category === 'unauthenticated' ||
      errorInfo?.category === 'auth_changed'
    ) {
      return false;
    }

    const nowIso = new Date().toISOString();
    const metadata: MigrationRunMetadata = {
      migrationId,
      uid,
      status,
      startedAt,
      updatedAt: nowIso,
      completedAt,
      schemaVersion: DATABASE_SCHEMA_VERSION,
      perTableLocalCounts: { ...perTableLocalCounts },
      uploadedCounts: { ...uploadedCounts },
      skippedMatchingCounts: { ...skippedMatchingCounts },
      conflictCounts: { ...conflictCounts },
      failedCounts: { ...failedCounts },
      verifiedCounts: { ...verifiedCounts },
      lastCheckpoint,
      errorCode: errorInfo?.code ?? null,
      errorMessage: errorInfo?.messageTh ?? null,
    };

    try {
      await remoteStore.saveMigrationRun(uid, metadata);
      return true;
    } catch {
      return false;
    }
  };

  try {
    onProgress?.({
      status: 'validating',
      currentTable: null,
      uploadedRecords: 0,
      totalToUpload: 0,
      currentBatch: 0,
      totalBatches: 0,
      percent: 5,
    });

    assertActiveUid(uid, getActiveUid);

    // Phase A: Always read & validate fresh local data without mutating IndexedDB
    const dataset = await readLocalDataset(database);
    validation = validateLocalDataset(dataset);
    perTableLocalCounts = { ...validation.counts };

    if (!validation.valid) {
      const validationErr = createMigrationError(
        'validation_failed',
        'migration/validation-failed',
        `พบข้อมูลในเครื่องที่ไม่ผ่านการตรวจสอบ ${validation.issues.length} รายการ กรุณาตรวจสอบรายละเอียดก่อนย้ายข้อมูล`,
        false,
      );
      return {
        migrationId,
        uid,
        status: 'failed',
        startedAt,
        updatedAt: new Date().toISOString(),
        completedAt: null,
        validation,
        perTableLocalCounts,
        uploadedCounts,
        skippedMatchingCounts,
        conflictCounts,
        failedCounts,
        conflicts,
        failedRecords,
        verification: null,
        lastCheckpoint: null,
        error: validationErr,
        metadataSaved: false,
      };
    }

    // Phase B: Re-check remote existence & content before uploading
    const classified = await classifyDatasetAgainstRemote(
      uid,
      dataset,
      remoteStore,
      getActiveUid,
    );
    skippedMatchingCounts = { ...classified.skippedMatchingCounts };
    conflictCounts = { ...classified.conflictCounts };
    conflicts = classified.conflicts;

    if (conflicts.length > 0) {
      const conflictErr = createMigrationError(
        'conflict',
        'migration/conflict-detected',
        `พบข้อมูลที่มีเนื้อหาต่างกันระหว่างในเครื่องกับบนคลาวด์ ${conflicts.length} รายการ ระบบจึงหยุดอัปโหลดรายการเหล่านี้โดยไม่เขียนทับ กรุณาตรวจสอบรายการที่ขัดแย้งก่อนดำเนินการต่อ`,
        false,
      );
      const metadataSaved = await persistMetadataBestEffort(
        'conflict',
        conflictErr,
        null,
      );
      return {
        migrationId,
        uid,
        status: 'conflict',
        startedAt,
        updatedAt: new Date().toISOString(),
        completedAt: null,
        validation,
        perTableLocalCounts,
        uploadedCounts,
        skippedMatchingCounts,
        conflictCounts,
        failedCounts,
        conflicts,
        failedRecords,
        verification: null,
        lastCheckpoint: null,
        error: conflictErr,
        metadataSaved,
      };
    }

    // Phase C: Chunked batched upload (<= 400 writes per batch)
    const operationsToUpload = classified.operationsToUpload;
    const totalToUpload = operationsToUpload.length;
    const chunks = chunkOperations(operationsToUpload, effectiveBatchSize);

    if (totalToUpload > 0) {
      await persistMetadataBestEffort('uploading', null, null);
    }

    onProgress?.({
      status: 'uploading',
      currentTable: chunks[0]?.[0]?.table ?? null,
      uploadedRecords: 0,
      totalToUpload,
      currentBatch: chunks.length > 0 ? 1 : 0,
      totalBatches: chunks.length,
      percent: totalToUpload === 0 ? 85 : 15,
    });

    for (let batchIndex = 0; batchIndex < chunks.length; batchIndex += 1) {
      const chunk = chunks[batchIndex];
      assertActiveUid(uid, getActiveUid);

      const batchNumber = batchIndex + 1;
      const uploadedBefore = sumTableCounts(uploadedCounts);
      onProgress?.({
        status: 'uploading',
        currentTable: chunk[0].table,
        uploadedRecords: uploadedBefore,
        totalToUpload,
        currentBatch: batchNumber,
        totalBatches: chunks.length,
        percent:
          totalToUpload > 0
            ? Math.min(89, 15 + Math.round((uploadedBefore / totalToUpload) * 75))
            : 85,
      });

      try {
        await remoteStore.commitBatch(uid, chunk);
      } catch (batchErr) {
        const mapped = mapMigrationError(batchErr);
        for (const op of chunk) {
          failedCounts[op.table] += 1;
          failedRecords.push({
            table: op.table,
            recordId: op.id,
            reasonTh: mapped.messageTh,
          });
        }

        const anyUploaded = sumTableCounts(uploadedCounts) > 0;
        const failureStatus: MigrationRunStatus =
          mapped.category === 'unauthenticated' ||
          mapped.category === 'auth_changed' ||
          mapped.retryable
            ? 'interrupted'
            : anyUploaded
              ? 'completed_with_errors'
              : 'failed';

        const metadataSaved = await persistMetadataBestEffort(
          failureStatus,
          mapped,
          null,
        );

        return {
          migrationId,
          uid,
          status: failureStatus,
          startedAt,
          updatedAt: new Date().toISOString(),
          completedAt: null,
          validation,
          perTableLocalCounts,
          uploadedCounts,
          skippedMatchingCounts,
          conflictCounts,
          failedCounts,
          conflicts,
          failedRecords,
          verification: null,
          lastCheckpoint,
          error: mapped,
          metadataSaved,
        };
      }

      for (const op of chunk) {
        uploadedCounts[op.table] += 1;
      }

      const lastOp = chunk[chunk.length - 1];
      lastCheckpoint = {
        table: lastOp.table,
        lastDocumentId: lastOp.id,
        batchIndex: batchNumber,
        totalBatches: chunks.length,
        updatedAt: new Date().toISOString(),
      };

      const uploadedAfter = sumTableCounts(uploadedCounts);
      onProgress?.({
        status: 'uploading',
        currentTable: lastOp.table,
        uploadedRecords: uploadedAfter,
        totalToUpload,
        currentBatch: batchNumber,
        totalBatches: chunks.length,
        percent:
          totalToUpload > 0
            ? Math.min(90, 15 + Math.round((uploadedAfter / totalToUpload) * 75))
            : 85,
      });

      await persistMetadataBestEffort('uploading', null, null);
    }

    // Phase D: Read-back verification (mandatory before claiming success)
    onProgress?.({
      status: 'verifying',
      currentTable: null,
      uploadedRecords: totalToUpload,
      totalToUpload,
      currentBatch: chunks.length,
      totalBatches: chunks.length,
      percent: 95,
    });

    assertActiveUid(uid, getActiveUid);
    verification = await verifyRemoteDataset({
      uid,
      dataset,
      remoteStore,
      getActiveUid,
    });

    for (const table of MIGRATION_TABLES) {
      verifiedCounts[table] = verification.perTable[table].verifiedCount;
    }

    if (!verification.verified) {
      const verifyError = createMigrationError(
        'verification_failed',
        'migration/verification-mismatch',
        `ตรวจสอบข้อมูลหลังอัปโหลดไม่ตรงกันจำนวน ${verification.mismatches.length} รายการ ข้อมูลในเครื่องยังอยู่ครบถ้วน สามารถกดลองใหม่ได้อย่างปลอดภัย`,
        true,
      );
      const metadataSaved = await persistMetadataBestEffort(
        'completed_with_errors',
        verifyError,
        null,
      );
      return {
        migrationId,
        uid,
        status: 'completed_with_errors',
        startedAt,
        updatedAt: new Date().toISOString(),
        completedAt: null,
        validation,
        perTableLocalCounts,
        uploadedCounts,
        skippedMatchingCounts,
        conflictCounts,
        failedCounts,
        conflicts,
        failedRecords,
        verification,
        lastCheckpoint,
        error: verifyError,
        metadataSaved,
      };
    }

    const completedAt = new Date().toISOString();
    const metadataSaved = await persistMetadataBestEffort(
      'completed',
      null,
      completedAt,
    );

    onProgress?.({
      status: 'completed',
      currentTable: null,
      uploadedRecords: totalToUpload,
      totalToUpload,
      currentBatch: chunks.length,
      totalBatches: chunks.length,
      percent: 100,
    });

    return {
      migrationId,
      uid,
      status: 'completed',
      startedAt,
      updatedAt: completedAt,
      completedAt,
      validation,
      perTableLocalCounts,
      uploadedCounts,
      skippedMatchingCounts,
      conflictCounts,
      failedCounts,
      conflicts,
      failedRecords,
      verification,
      lastCheckpoint,
      error: null,
      metadataSaved,
    };
  } catch (err) {
    const mapped = mapMigrationError(err);
    const anyUploaded = sumTableCounts(uploadedCounts) > 0;
    const failureStatus: MigrationRunStatus =
      mapped.category === 'unauthenticated' ||
      mapped.category === 'auth_changed' ||
      mapped.retryable
        ? 'interrupted'
        : anyUploaded
          ? 'completed_with_errors'
          : 'failed';

    const metadataSaved = await persistMetadataBestEffort(
      failureStatus,
      mapped,
      null,
    );

    return {
      migrationId,
      uid,
      status: failureStatus,
      startedAt,
      updatedAt: new Date().toISOString(),
      completedAt: null,
      validation,
      perTableLocalCounts,
      uploadedCounts,
      skippedMatchingCounts,
      conflictCounts,
      failedCounts,
      conflicts,
      failedRecords,
      verification,
      lastCheckpoint,
      error: mapped,
      metadataSaved,
    };
  } finally {
    migrationInFlight = false;
  }
}
