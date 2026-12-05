import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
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
  buildMigrationPreview,
  executeInitialMigration,
  MIGRATION_BATCH_SIZE,
  MIGRATION_TABLES,
  resetMigrationLockForTests,
  sanitizeRecordForFirestore,
  sumTableCounts,
  validateLocalDataset,
  readLocalDataset,
  type MigrationRemoteStore,
  type MigrationRunMetadata,
  type MigrationTableName,
  type MigrationWriteOperation,
} from '@/migration';
import type { Milestone, Subtask } from '@/types';

const createdDatabases: AcademicPlannerDatabase[] = [];

function createTestDatabase(suffix: string): AcademicPlannerDatabase {
  const dbName = `AcademicPlannerMigrationTest_${suffix}_${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
  const testDb = new AcademicPlannerDatabase(dbName);
  createdDatabases.push(testDb);
  return testDb;
}

class InMemoryMockRemoteStore implements MigrationRemoteStore {
  public collections = new Map<string, Map<MigrationTableName, Map<string, Record<string, unknown>>>>();
  public migrationRuns = new Map<string, MigrationRunMetadata[]>();
  public commitCalls: Array<{ uid: string; ops: MigrationWriteOperation[] }> = [];
  public fetchCollectionHook?: (
    uid: string,
    table: MigrationTableName,
    callNumber: number,
    defaultMap: Map<string, Record<string, unknown>>,
  ) => Promise<Map<string, Record<string, unknown>>> | Map<string, Record<string, unknown>>;
  public commitBatchHook?: (
    uid: string,
    ops: MigrationWriteOperation[],
    callNumber: number,
  ) => Promise<void> | void;
  public saveRunHook?: (uid: string, run: MigrationRunMetadata) => Promise<void> | void;
  private fetchCounter = 0;
  private commitCounter = 0;

  private ensureUserTables(uid: string) {
    let userTables = this.collections.get(uid);
    if (!userTables) {
      userTables = new Map();
      for (const table of MIGRATION_TABLES) {
        userTables.set(table, new Map());
      }
      this.collections.set(uid, userTables);
    }
    return userTables;
  }

  public seedDoc(
    uid: string,
    table: MigrationTableName,
    id: string,
    data: Record<string, unknown>,
  ): void {
    const userTables = this.ensureUserTables(uid);
    userTables.get(table)!.set(id, structuredClone(sanitizeRecordForFirestore(data)));
  }

  public getDoc(
    uid: string,
    table: MigrationTableName,
    id: string,
  ): Record<string, unknown> | undefined {
    return this.collections.get(uid)?.get(table)?.get(id);
  }

  public getTotalDocs(uid: string): number {
    const userTables = this.collections.get(uid);
    if (!userTables) {
      return 0;
    }
    let total = 0;
    for (const table of MIGRATION_TABLES) {
      total += userTables.get(table)?.size ?? 0;
    }
    return total;
  }

  async fetchCollection(
    uid: string,
    table: MigrationTableName,
  ): Promise<Map<string, Record<string, unknown>>> {
    this.fetchCounter += 1;
    const tableMap = this.ensureUserTables(uid).get(table)!;
    const clone = new Map<string, Record<string, unknown>>();
    for (const [id, data] of tableMap.entries()) {
      clone.set(id, structuredClone(data));
    }
    if (this.fetchCollectionHook) {
      return await this.fetchCollectionHook(uid, table, this.fetchCounter, clone);
    }
    return clone;
  }

  async commitBatch(
    uid: string,
    operations: MigrationWriteOperation[],
  ): Promise<void> {
    this.commitCounter += 1;
    if (this.commitBatchHook) {
      await this.commitBatchHook(uid, operations, this.commitCounter);
    }
    this.commitCalls.push({
      uid,
      ops: operations.map((op) => structuredClone(op)),
    });
    const userTables = this.ensureUserTables(uid);
    for (const op of operations) {
      userTables
        .get(op.table)!
        .set(op.id, structuredClone(sanitizeRecordForFirestore(op.data)));
    }
  }

  async saveMigrationRun(uid: string, run: MigrationRunMetadata): Promise<void> {
    if (this.saveRunHook) {
      await this.saveRunHook(uid, run);
    }
    const existing = this.migrationRuns.get(uid) ?? [];
    const filtered = existing.filter((r) => r.migrationId !== run.migrationId);
    filtered.unshift(structuredClone(run));
    this.migrationRuns.set(uid, filtered);
  }

  async listMigrationRuns(uid: string): Promise<MigrationRunMetadata[]> {
    return structuredClone(this.migrationRuns.get(uid) ?? []);
  }
}

async function seedFullSevenTableDatabase(testDb: AcademicPlannerDatabase) {
  await bootstrapDatabase(testDb);
  const sem = await createSemester(
    { id: 'sem-1', name: '1/2569', academicYear: 2569, term: '1', isCurrent: true },
    testDb,
  );
  const sub = await createSubject(
    {
      id: 'sub-1',
      name: 'โครงสร้างข้อมูล',
      code: 'CS101',
      semesterId: sem.id,
      color: 'sage',
    },
    testDb,
  );
  const proj = await createProject(
    {
      id: 'proj-1',
      title: 'ระบบจัดการหอพัก',
      subjectId: sub.id,
      semesterId: sem.id,
      dueDate: '2026-12-20',
    },
    testDb,
  );
  const ms = await createMilestone(
    {
      id: 'ms-1',
      projectId: proj.id,
      title: 'ออกแบบ ER Diagram',
      dueDate: '2026-12-12',
    },
    testDb,
  );
  const task = await createTask(
    {
      id: 'task-1',
      title: 'เตรียมสไลด์นำเสนอ',
      subjectId: sub.id,
      projectId: proj.id,
      milestoneId: ms.id,
      category: 'class_activity',
      scheduledDate: '2026-12-10',
      links: [{ label: 'สไลด์', url: 'https://example.com/slides' }],
    },
    testDb,
  );
  const subtask = await createSubtask(
    {
      id: 'subtask-1',
      taskId: task.id,
      title: 'ร่างหัวข้อหลัก',
    },
    testDb,
  );

  return { sem, sub, proj, ms, task, subtask };
}

describe('Phase 2 Safe Initial Data Migration to Firestore', () => {
  beforeEach(() => {
    resetMigrationLockForTests();
  });

  afterEach(async () => {
    resetMigrationLockForTests();
    while (createdDatabases.length > 0) {
      const testDb = createdDatabases.pop();
      if (testDb) {
        await testDb.delete();
      }
    }
  });

  it('1. handles an empty local database across all 7 tables cleanly', async () => {
    const emptyDb = createTestDatabase('empty');
    const remoteStore = new InMemoryMockRemoteStore();
    const uid = 'uid-empty-1';

    const dataset = await readLocalDataset(emptyDb);
    const validation = validateLocalDataset(dataset);
    expect(validation.valid).toBe(true);
    expect(validation.totalRecords).toBe(0);

    const preview = await buildMigrationPreview({
      uid,
      database: emptyDb,
      remoteStore,
      getActiveUid: () => uid,
    });
    expect(preview.totalLocalRecords).toBe(0);
    expect(preview.totalNewUploads).toBe(0);

    const result = await executeInitialMigration({
      uid,
      database: emptyDb,
      remoteStore,
      getActiveUid: () => uid,
    });
    expect(result.status).toBe('completed');
    expect(result.verification?.verified).toBe(true);
    expect(result.verification?.totalVerified).toBe(0);
    expect(remoteStore.commitCalls).toHaveLength(0);
    expect(remoteStore.getTotalDocs(uid)).toBe(0);
  });

  it('2. copies all 7 tables preserving exact IDs under users/{uid} without mutating AcademicPlannerDB', async () => {
    expect(DATABASE_NAME).toBe('AcademicPlannerDB');
    expect(DATABASE_SCHEMA_VERSION).toBe(3);

    const testDb = createTestDatabase('valid-all-7');
    await seedFullSevenTableDatabase(testDb);
    const countsBefore = await getDatabaseStoreCounts(testDb);

    const remoteStore = new InMemoryMockRemoteStore();
    const uid = 'uid-student-a';

    const preview = await buildMigrationPreview({
      uid,
      database: testDb,
      remoteStore,
      getActiveUid: () => uid,
    });
    expect(preview.validation.valid).toBe(true);
    expect(preview.totalLocalRecords).toBe(7);
    expect(preview.totalNewUploads).toBe(7);
    expect(preview.totalConflicts).toBe(0);

    const result = await executeInitialMigration({
      uid,
      database: testDb,
      remoteStore,
      getActiveUid: () => uid,
    });

    expect(result.status).toBe('completed');
    expect(result.error).toBeNull();
    expect(result.verification?.verified).toBe(true);
    expect(result.verification?.totalVerified).toBe(7);
    expect(sumTableCounts(result.uploadedCounts)).toBe(7);
    expect(remoteStore.getTotalDocs(uid)).toBe(7);

    // Exact IDs preserved
    expect(remoteStore.getDoc(uid, 'semesters', 'sem-1')?.id).toBe('sem-1');
    expect(remoteStore.getDoc(uid, 'subjects', 'sub-1')?.semesterId).toBe('sem-1');
    expect(remoteStore.getDoc(uid, 'projects', 'proj-1')?.subjectId).toBe('sub-1');
    expect(remoteStore.getDoc(uid, 'milestones', 'ms-1')?.projectId).toBe('proj-1');
    expect(remoteStore.getDoc(uid, 'tasks', 'task-1')?.milestoneId).toBe('ms-1');
    expect(remoteStore.getDoc(uid, 'subtasks', 'subtask-1')?.taskId).toBe('task-1');
    expect(remoteStore.getDoc(uid, 'settings', 'app-settings')?.id).toBe('app-settings');

    // Run metadata saved under users/{uid}/migrationRuns
    const runs = await remoteStore.listMigrationRuns(uid);
    expect(runs).toHaveLength(1);
    expect(runs[0].status).toBe('completed');
    expect(runs[0].migrationId).toBe(result.migrationId);

    // Local Dexie database remains completely intact
    expect(await getDatabaseStoreCounts(testDb)).toEqual(countsBefore);
    expect((await getAllTasks(testDb)).map((t) => t.id)).toEqual(['task-1']);
  });

  it('3. allows missing optional relationships without validation errors', async () => {
    const testDb = createTestDatabase('optional-rels');
    await bootstrapDatabase(testDb);
    const nowIso = new Date().toISOString();
    await testDb.subjects.add({
      id: 'sub-opt',
      name: 'วิชาอิสระ',
      color: 'butter',
      isArchived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    await createProject(
      { id: 'proj-opt', title: 'โปรเจกต์ส่วนตัว' }, // optional subjectId & semesterId omitted
      testDb,
    );
    await createTask(
      { id: 'task-opt', title: 'อ่านบทความวิจัย', category: 'reading' }, // optional refs omitted
      testDb,
    );

    const remoteStore = new InMemoryMockRemoteStore();
    const uid = 'uid-optional';
    const result = await executeInitialMigration({
      uid,
      database: testDb,
      remoteStore,
      getActiveUid: () => uid,
    });

    expect(result.validation.valid).toBe(true);
    expect(result.validation.issues).toHaveLength(0);
    expect(result.status).toBe('completed');
    expect(result.verification?.totalVerified).toBe(4);
  });

  it('4. detects invalid required & dangling relationships and blocks migration without writing remotely or mutating local data', async () => {
    const testDb = createTestDatabase('invalid-rels');
    await bootstrapDatabase(testDb);

    // Insert dangling milestone (projectId does not exist) & subtask (taskId does not exist) & bad task ref
    const nowIso = new Date().toISOString();
    await testDb.milestones.add({
      id: 'ms-orphan',
      projectId: 'missing-project-999',
      title: 'ไมล์สโตนกำพร้า',
      status: 'pending',
      orderIndex: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    } as Milestone);
    await testDb.subtasks.add({
      id: 'subtask-orphan',
      taskId: 'missing-task-999',
      title: 'งานย่อยกำพร้า',
      isCompleted: false,
      orderIndex: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    } as Subtask);
    await testDb.tasks.add({
      id: 'task-bad-subj',
      title: 'งานอ้างอิงวิชาผิด',
      category: 'homework',
      status: 'todo',
      priority: 'medium',
      subjectId: 'missing-subj-999',
      orderIndex: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const remoteStore = new InMemoryMockRemoteStore();
    const uid = 'uid-invalid';

    const preview = await buildMigrationPreview({
      uid,
      database: testDb,
      remoteStore,
      getActiveUid: () => uid,
    });
    expect(preview.validation.valid).toBe(false);
    expect(preview.validation.issues.length).toBe(3);
    expect(preview.validation.issues.map((i) => i.table)).toEqual(
      expect.arrayContaining(['milestones', 'subtasks', 'tasks']),
    );
    expect(preview.validation.issues.find((i) => i.table === 'milestones')?.recordId).toBe(
      'ms-orphan',
    );

    const result = await executeInitialMigration({
      uid,
      database: testDb,
      remoteStore,
      getActiveUid: () => uid,
    });
    expect(result.status).toBe('failed');
    expect(result.error?.category).toBe('validation_failed');
    expect(remoteStore.commitCalls).toHaveLength(0);
    expect(remoteStore.getTotalDocs(uid)).toBe(0);

    // Local inconsistent records were NOT altered or deleted
    expect((await getAllMilestones(testDb)).map((m) => m.id)).toEqual(['ms-orphan']);
    expect((await getAllSubtasks(testDb)).map((s) => s.id)).toEqual(['subtask-orphan']);
  });

  it('5. chunks large uploads safely within <= 400 operations per batch across all 7 tables', async () => {
    const testDb = createTestDatabase('batch-400');
    await seedFullSevenTableDatabase(testDb);

    // Add 405 extra tasks so total = 412 docs -> requires >1 chunk even at max 400 batch size
    const nowIso = new Date().toISOString();
    const bulkTasks = Array.from({ length: 405 }, (_, idx) => ({
      id: `bulk-task-${idx}`,
      title: `งานทดสอบที่ ${idx}`,
      category: 'homework' as const,
      status: 'todo' as const,
      priority: 'medium' as const,
      orderIndex: idx + 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    }));
    await testDb.tasks.bulkAdd(bulkTasks);

    const remoteStore = new InMemoryMockRemoteStore();
    const uid = 'uid-chunk';
    const result = await executeInitialMigration({
      uid,
      database: testDb,
      remoteStore,
      getActiveUid: () => uid,
      batchSize: 999, // Verify engine clamps to MIGRATION_BATCH_SIZE (400)
    });

    expect(result.status).toBe('completed');
    expect(result.verification?.totalVerified).toBe(412);
    expect(remoteStore.commitCalls).toHaveLength(2);
    expect(remoteStore.commitCalls[0].ops).toHaveLength(MIGRATION_BATCH_SIZE);
    expect(remoteStore.commitCalls[1].ops).toHaveLength(12);
  });

  it('6. skips existing matching remote documents without unnecessary rewrites', async () => {
    const testDb = createTestDatabase('matching-remote');
    await seedFullSevenTableDatabase(testDb);
    const localSnapshot = await readLocalDataset(testDb);

    const remoteStore = new InMemoryMockRemoteStore();
    const uid = 'uid-match';
    for (const table of MIGRATION_TABLES) {
      for (const row of localSnapshot[table]) {
        remoteStore.seedDoc(uid, table, row.id, row as unknown as Record<string, unknown>);
      }
    }

    const preview = await buildMigrationPreview({
      uid,
      database: testDb,
      remoteStore,
      getActiveUid: () => uid,
    });
    expect(preview.totalNewUploads).toBe(0);
    expect(preview.totalMatching).toBe(7);
    expect(preview.totalConflicts).toBe(0);

    const result = await executeInitialMigration({
      uid,
      database: testDb,
      remoteStore,
      getActiveUid: () => uid,
    });
    expect(result.status).toBe('completed');
    expect(sumTableCounts(result.uploadedCounts)).toBe(0);
    expect(sumTableCounts(result.skippedMatchingCounts)).toBe(7);
    expect(remoteStore.commitCalls).toHaveLength(0);
    expect(result.verification?.verified).toBe(true);
  });

  it('7. preserves both local and differing remote documents without overwriting on conflict', async () => {
    const testDb = createTestDatabase('conflict');
    await seedFullSevenTableDatabase(testDb);

    const remoteStore = new InMemoryMockRemoteStore();
    const uid = 'uid-conflict';
    const remoteTaskVersion = {
      id: 'task-1',
      title: 'ชื่องานเวอร์ชันคลาวด์ที่แก้ไว้',
      category: 'class_activity',
      status: 'done',
      priority: 'high',
      subjectId: 'sub-1',
      projectId: 'proj-1',
      milestoneId: 'ms-1',
      scheduledDate: '2026-12-10',
      orderIndex: 0,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-02T00:00:00.000Z',
    };
    remoteStore.seedDoc(uid, 'tasks', 'task-1', remoteTaskVersion);

    const preview = await buildMigrationPreview({
      uid,
      database: testDb,
      remoteStore,
      getActiveUid: () => uid,
    });
    expect(preview.totalConflicts).toBe(1);
    expect(preview.conflicts[0].table).toBe('tasks');
    expect(preview.conflicts[0].recordId).toBe('task-1');
    expect(preview.conflicts[0].differingFields).toContain('title');
    expect(preview.conflicts[0].remoteRecord.title).toBe('ชื่องานเวอร์ชันคลาวด์ที่แก้ไว้');
    expect(preview.conflicts[0].localRecord.title).toBe('เตรียมสไลด์นำเสนอ');

    const result = await executeInitialMigration({
      uid,
      database: testDb,
      remoteStore,
      getActiveUid: () => uid,
    });
    expect(result.status).toBe('conflict');
    expect(result.error?.category).toBe('conflict');
    expect(remoteStore.commitCalls).toHaveLength(0);
    // Remote record preserved unchanged; local record preserved unchanged
    expect(remoteStore.getDoc(uid, 'tasks', 'task-1')?.title).toBe(
      'ชื่องานเวอร์ชันคลาวด์ที่แก้ไว้',
    );
    expect((await getAllTasks(testDb))[0].title).toBe('เตรียมสไลด์นำเสนอ');
  });

  it('8 & 9. records checkpoint on partial interruption and resumes idempotently without duplicating uploaded records', async () => {
    const testDb = createTestDatabase('interrupt-resume');
    await seedFullSevenTableDatabase(testDb);

    const remoteStore = new InMemoryMockRemoteStore();
    const uid = 'uid-resume';

    // Interrupt on batch #2 (with batchSize = 2 across 7 items => 4 batches total)
    remoteStore.commitBatchHook = (_u, _ops, callNumber) => {
      if (callNumber === 2) {
        throw Object.assign(new Error('Network unavailable'), {
          code: 'unavailable',
        });
      }
    };

    const interruptedResult = await executeInitialMigration({
      uid,
      database: testDb,
      remoteStore,
      getActiveUid: () => uid,
      batchSize: 2,
    });

    expect(interruptedResult.status).toBe('interrupted');
    expect(interruptedResult.error?.retryable).toBe(true);
    expect(sumTableCounts(interruptedResult.uploadedCounts)).toBe(2);
    expect(sumTableCounts(interruptedResult.failedCounts)).toBe(2);
    expect(interruptedResult.lastCheckpoint?.batchIndex).toBe(1);
    expect(remoteStore.getTotalDocs(uid)).toBe(2);

    // Metadata exists as interrupted — NEVER marks completed
    const savedRunsBeforeResume = await remoteStore.listMigrationRuns(uid);
    expect(savedRunsBeforeResume[0].status).toBe('interrupted');

    // Clear injected failure and resume safely
    remoteStore.commitBatchHook = undefined;
    remoteStore.commitCalls = [];

    const resumedResult = await executeInitialMigration({
      uid,
      database: testDb,
      remoteStore,
      getActiveUid: () => uid,
      batchSize: 2,
    });

    expect(resumedResult.status).toBe('completed');
    expect(sumTableCounts(resumedResult.skippedMatchingCounts)).toBe(2);
    expect(sumTableCounts(resumedResult.uploadedCounts)).toBe(5);
    expect(resumedResult.verification?.verified).toBe(true);
    expect(resumedResult.verification?.totalVerified).toBe(7);
    expect(remoteStore.getTotalDocs(uid)).toBe(7);
    expect(await getDatabaseStoreCounts(testDb)).toEqual({
      semesters: 1,
      subjects: 1,
      projects: 1,
      milestones: 1,
      tasks: 1,
      subtasks: 1,
      settings: 1,
    });
  });

  it('10. prevents duplicate concurrent migration attempts safely', async () => {
    const testDb = createTestDatabase('duplicate-attempt');
    await seedFullSevenTableDatabase(testDb);
    const remoteStore = new InMemoryMockRemoteStore();
    const uid = 'uid-dup';

    let releaseFirstBatch!: () => void;
    const firstBatchGate = new Promise<void>((resolve) => {
      releaseFirstBatch = resolve;
    });
    let firstCommitEntered!: () => void;
    const enteredPromise = new Promise<void>((resolve) => {
      firstCommitEntered = resolve;
    });

    remoteStore.commitBatchHook = async (_u, _ops, callNumber) => {
      if (callNumber === 1) {
        firstCommitEntered();
        await firstBatchGate;
      }
    };

    const firstRunPromise = executeInitialMigration({
      uid,
      database: testDb,
      remoteStore,
      getActiveUid: () => uid,
    });

    await enteredPromise;

    const duplicateAttempt = await executeInitialMigration({
      uid,
      database: testDb,
      remoteStore,
      getActiveUid: () => uid,
    });

    expect(duplicateAttempt.status).toBe('failed');
    expect(duplicateAttempt.error?.category).toBe('duplicate_run');

    releaseFirstBatch();
    const firstRunResult = await firstRunPromise;
    expect(firstRunResult.status).toBe('completed');
  });

  it('11. halts immediately with zero further writes if the user signs out or switches UID mid-migration', async () => {
    const testDb = createTestDatabase('signout-mid');
    await seedFullSevenTableDatabase(testDb);
    const remoteStore = new InMemoryMockRemoteStore();
    const uid = 'uid-signout';

    let currentActiveUid: string | null = uid;
    remoteStore.commitBatchHook = (_u, _ops, callNumber) => {
      // Simulate user signing out right after batch 1 commits
      if (callNumber === 1) {
        currentActiveUid = null;
      }
    };

    const signoutResult = await executeInitialMigration({
      uid,
      database: testDb,
      remoteStore,
      getActiveUid: () => currentActiveUid,
      batchSize: 2,
    });

    expect(signoutResult.status).toBe('interrupted');
    expect(signoutResult.error?.category).toBe('unauthenticated');
    expect(remoteStore.commitCalls).toHaveLength(1);
    expect(remoteStore.getTotalDocs(uid)).toBe(2);

    // Also test switching to a different UID mid-migration
    const testDb2 = createTestDatabase('uid-switch');
    await seedFullSevenTableDatabase(testDb2);
    const remoteStore2 = new InMemoryMockRemoteStore();
    let switchedUid: string | null = 'uid-user-one';
    remoteStore2.commitBatchHook = (_u, _ops, callNumber) => {
      if (callNumber === 1) {
        switchedUid = 'uid-user-two';
      }
    };

    const switchResult = await executeInitialMigration({
      uid: 'uid-user-one',
      database: testDb2,
      remoteStore: remoteStore2,
      getActiveUid: () => switchedUid,
      batchSize: 2,
    });

    expect(switchResult.status).toBe('interrupted');
    expect(switchResult.error?.category).toBe('auth_changed');
    expect(remoteStore2.getTotalDocs('uid-user-two')).toBe(0);
  });

  it('12 & 13. maps network failures as retryable interrupted and permission errors as non-retryable failed', async () => {
    const testDb = createTestDatabase('net-and-perm');
    await seedFullSevenTableDatabase(testDb);
    const uid = 'uid-errors';

    const networkStore = new InMemoryMockRemoteStore();
    networkStore.fetchCollectionHook = () => {
      throw Object.assign(new Error('network down'), {
        code: 'auth/network-request-failed',
      });
    };

    const networkResult = await executeInitialMigration({
      uid,
      database: testDb,
      remoteStore: networkStore,
      getActiveUid: () => uid,
    });
    expect(networkResult.status).toBe('interrupted');
    expect(networkResult.error?.category).toBe('network');
    expect(networkResult.error?.retryable).toBe(true);

    const permStore = new InMemoryMockRemoteStore();
    permStore.fetchCollectionHook = () => {
      throw Object.assign(new Error('Missing or insufficient permissions'), {
        code: 'permission-denied',
      });
    };

    const permResult = await executeInitialMigration({
      uid,
      database: testDb,
      remoteStore: permStore,
      getActiveUid: () => uid,
    });
    expect(permResult.status).toBe('failed');
    expect(permResult.error?.category).toBe('permission_denied');
    expect(permResult.error?.retryable).toBe(false);
    expect(permStore.commitCalls).toHaveLength(0);
  });

  it('14. fails verification and preserves all local & remote data when read-back finds missing docs or relationship mismatch', async () => {
    const testDb = createTestDatabase('verify-mismatch');
    await seedFullSevenTableDatabase(testDb);
    const remoteStore = new InMemoryMockRemoteStore();
    const uid = 'uid-verify-fail';

    // Pre-fetch checks tables once (7 fetches), commit runs, then verify reads all 7 tables again (fetches 8..14).
    // Tamper remote task's subjectId during verification readback.
    remoteStore.fetchCollectionHook = (_u, table, callNumber, defaultMap) => {
      if (callNumber > 7 && table === 'tasks') {
        const tampered = defaultMap.get('task-1');
        if (tampered) {
          tampered.subjectId = 'corrupted-subject-id';
        }
      }
      if (callNumber > 7 && table === 'subtasks') {
        defaultMap.delete('subtask-1');
      }
      return defaultMap;
    };

    const result = await executeInitialMigration({
      uid,
      database: testDb,
      remoteStore,
      getActiveUid: () => uid,
    });

    expect(result.status).toBe('completed_with_errors');
    expect(result.error?.category).toBe('verification_failed');
    expect(result.verification?.verified).toBe(false);
    expect(result.verification?.mismatches).toHaveLength(2);
    expect(
      result.verification?.mismatches.find((m) => m.table === 'tasks')?.reason,
    ).toBe('relationship_mismatch');
    expect(
      result.verification?.mismatches.find((m) => m.table === 'subtasks')?.reason,
    ).toBe('missing');

    // Local records untouched & project intact
    expect((await getAllProjects({ includeArchived: true }, testDb)).map((p) => p.id)).toEqual([
      'proj-1',
    ]);
    expect((await getAllSubtasks(testDb)).map((s) => s.id)).toEqual(['subtask-1']);
  });
});
