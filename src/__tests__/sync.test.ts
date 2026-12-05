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
  deleteTask,
  getAllMilestones,
  getAllProjects,
  getAllSubtasks,
  getAllTasks,
  getDatabaseStoreCounts,
  updateAppSettings,
  updateTask,
} from '@/database';
import {
  MIGRATION_TABLES,
  sanitizeRecordForFirestore,
  type MigrationTableName,
} from '@/migration';
import {
  AcademicPlannerSyncDatabase,
  attachLocalMutationHooks,
  enqueueLocalMutations,
  makeConflictKey,
  resetSyncLocksForTests,
  resolveSyncConflict,
  runTwoWaySync,
  type LocalMutationEvent,
  type SyncRemoteAdapter,
  type SyncRemoteCollections,
  type SyncRemoteWriteOperation,
} from '@/sync';

const createdAppDbs: AcademicPlannerDatabase[] = [];
const createdSyncDbs: AcademicPlannerSyncDatabase[] = [];

function createAppDb(suffix: string): AcademicPlannerDatabase {
  const db = new AcademicPlannerDatabase(
    `AppSyncTest_${suffix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  );
  createdAppDbs.push(db);
  return db;
}

function createSyncDb(suffix: string): AcademicPlannerSyncDatabase {
  const db = new AcademicPlannerSyncDatabase(
    `SyncMetaTest_${suffix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  );
  createdSyncDbs.push(db);
  return db;
}

class InMemorySyncRemoteAdapter implements SyncRemoteAdapter {
  public store = new Map<string, SyncRemoteCollections>();
  public commitCalls: Array<{ uid: string; ops: SyncRemoteWriteOperation[] }> = [];
  public fetchHook?: (uid: string) => Promise<void> | void;
  public commitHook?: (
    uid: string,
    ops: SyncRemoteWriteOperation[],
  ) => Promise<void> | void;

  private ensureUser(uid: string): SyncRemoteCollections {
    let cols = this.store.get(uid);
    if (!cols) {
      cols = {} as SyncRemoteCollections;
      for (const table of MIGRATION_TABLES) {
        cols[table] = new Map();
      }
      this.store.set(uid, cols);
    }
    return cols;
  }

  public seedDoc(
    uid: string,
    table: MigrationTableName,
    id: string,
    data: Record<string, unknown>,
  ): void {
    const cols = this.ensureUser(uid);
    cols[table].set(id, structuredClone(sanitizeRecordForFirestore(data)));
  }

  public getDoc(
    uid: string,
    table: MigrationTableName,
    id: string,
  ): Record<string, unknown> | undefined {
    return this.store.get(uid)?.[table]?.get(id);
  }

  async fetchAllCollections(uid: string): Promise<SyncRemoteCollections> {
    if (this.fetchHook) {
      await this.fetchHook(uid);
    }
    const cols = this.ensureUser(uid);
    const cloned = {} as SyncRemoteCollections;
    for (const table of MIGRATION_TABLES) {
      const m = new Map<string, Record<string, unknown>>();
      for (const [id, data] of cols[table].entries()) {
        m.set(id, structuredClone(data));
      }
      cloned[table] = m;
    }
    return cloned;
  }

  async commitWrites(
    uid: string,
    operations: SyncRemoteWriteOperation[],
  ): Promise<void> {
    if (this.commitHook) {
      await this.commitHook(uid, operations);
    }
    this.commitCalls.push({
      uid,
      ops: operations.map((op) => structuredClone(op)),
    });
    const cols = this.ensureUser(uid);
    for (const op of operations) {
      cols[op.table].set(
        op.id,
        structuredClone(sanitizeRecordForFirestore(op.data)),
      );
    }
  }

  subscribeAllCollections(): () => void {
    return () => {};
  }
}

async function seedSevenTables(appDb: AcademicPlannerDatabase) {
  await bootstrapDatabase(appDb);
  const sem = await createSemester(
    { id: 'sem-1', name: '1/2569', academicYear: 2569, term: '1', isCurrent: true },
    appDb,
  );
  const sub = await createSubject(
    { id: 'sub-1', name: 'คณิตศาสตร์ดิสครีต', code: 'CS102', semesterId: sem.id, color: 'sage' },
    appDb,
  );
  const proj = await createProject(
    { id: 'proj-1', title: 'ระบบจัดการงาน', subjectId: sub.id, semesterId: sem.id },
    appDb,
  );
  const ms = await createMilestone(
    { id: 'ms-1', projectId: proj.id, title: 'ส่งสเปก', dueDate: '2026-12-15' },
    appDb,
  );
  const task = await createTask(
    {
      id: 'task-1',
      title: 'ทบทวนกราฟ',
      subjectId: sub.id,
      projectId: proj.id,
      milestoneId: ms.id,
      category: 'reading',
      scheduledDate: '2026-12-08',
    },
    appDb,
  );
  const subtask = await createSubtask(
    { id: 'subtask-1', taskId: task.id, title: 'อ่านบทที่ 3' },
    appDb,
  );
  return { sem, sub, proj, ms, task, subtask };
}

function flushHooks(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 25);
  });
}

describe('Phase 3 Two-Way Offline-First Sync, Outbox, Tombstones & Conflict Resolution', () => {
  beforeEach(() => {
    resetSyncLocksForTests();
  });

  afterEach(async () => {
    resetSyncLocksForTests();
    while (createdAppDbs.length > 0) {
      await createdAppDbs.pop()?.delete();
    }
    while (createdSyncDbs.length > 0) {
      await createdSyncDbs.pop()?.delete();
    }
  });

  it('1. syncs two-way across two devices covering all 7 tables while preserving IDs and relationships', async () => {
    expect(DATABASE_NAME).toBe('AcademicPlannerDB');
    expect(DATABASE_SCHEMA_VERSION).toBe(3);

    const dbA = createAppDb('2way-a');
    const syncA = createSyncDb('2way-a');
    const dbB = createAppDb('2way-b');
    const syncB = createSyncDb('2way-b');
    const remote = new InMemorySyncRemoteAdapter();
    const uid = 'uid-multi-device';

    await seedSevenTables(dbA);

    // Device A pushes all 7 tables
    const resA1 = await runTwoWaySync({
      uid,
      deviceId: 'dev-a',
      database: dbA,
      syncDatabase: syncA,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });
    expect(resA1.status).toBe('synced');
    expect(resA1.pushedUpserts).toBe(7);

    // Device B (fresh empty DB) pulls all 7 tables cleanly
    const resB1 = await runTwoWaySync({
      uid,
      deviceId: 'dev-b',
      database: dbB,
      syncDatabase: syncB,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });
    expect(resB1.status).toBe('synced');
    expect(resB1.pulledUpserts).toBe(7);
    expect(await getDatabaseStoreCounts(dbB)).toEqual({
      semesters: 1,
      subjects: 1,
      projects: 1,
      milestones: 1,
      tasks: 1,
      subtasks: 1,
      settings: 1,
    });

    // Device B edits task -> syncs -> Device A pulls update
    await updateTask('task-1', { title: 'ทบทวนกราฟ (แก้จาก iPhone)', status: 'done' }, dbB);
    const resB2 = await runTwoWaySync({
      uid,
      deviceId: 'dev-b',
      database: dbB,
      syncDatabase: syncB,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });
    expect(resB2.pushedUpserts).toBe(1);

    const resA2 = await runTwoWaySync({
      uid,
      deviceId: 'dev-a',
      database: dbA,
      syncDatabase: syncA,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });
    expect(resA2.pulledUpserts).toBe(1);
    const updatedOnA = (await getAllTasks(dbA)).find((t) => t.id === 'task-1');
    expect(updatedOnA?.title).toBe('ทบทวนกราฟ (แก้จาก iPhone)');
    expect(updatedOnA?.status).toBe('done');
  });

  it('2. auto-aligns app-settings when only createdAt/updatedAt differ (IMG_5942 scenario) without overwriting cloud or flagging conflict', async () => {
    const dbB = createAppDb('settings-align');
    const syncB = createSyncDb('settings-align');
    const remote = new InMemorySyncRemoteAdapter();
    const uid = 'uid-settings-ts';

    // Cloud has earlier timestamps (same functional defaults)
    remote.seedDoc(uid, 'settings', 'app-settings', {
      id: 'app-settings',
      locale: 'th-TH',
      calendarEra: 'BE',
      weekStartsOn: 1,
      timezone: 'Asia/Bangkok',
      schemaVersion: 3,
      themePreference: 'warm-light',
      notificationsEnabled: false,
      notificationLeadDays: 1,
      createdAt: '2026-12-05T02:08:53.824Z',
      updatedAt: '2026-12-05T03:42:29.755Z',
    });

    // Device B bootstrapped app-settings locally with later timestamps
    await dbB.settings.put({
      id: 'app-settings',
      locale: 'th-TH',
      calendarEra: 'BE',
      weekStartsOn: 1,
      timezone: 'Asia/Bangkok',
      schemaVersion: 3,
      themePreference: 'warm-light',
      notificationsEnabled: false,
      notificationLeadDays: 1,
      createdAt: '2026-12-05T13:50:25.824Z',
      updatedAt: '2026-12-05T13:50:25.824Z',
    });

    const result = await runTwoWaySync({
      uid,
      deviceId: 'iphone-b',
      database: dbB,
      syncDatabase: syncB,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });

    expect(result.status).toBe('synced');
    expect(result.conflictCount).toBe(0);
    expect(result.autoAlignedSettings).toBe(true);
    expect(result.pushedUpserts).toBe(0);
    expect(result.pulledUpserts).toBe(1);
    expect(remote.commitCalls).toHaveLength(0);

    // Local adopted cloud timestamps while preserving settings
    const localSettings = await dbB.settings.get('app-settings');
    expect(localSettings?.createdAt).toBe('2026-12-05T02:08:53.824Z');
    expect(localSettings?.updatedAt).toBe('2026-12-05T03:42:29.755Z');

    // Subsequent sync is an immediate no-op
    const secondRun = await runTwoWaySync({
      uid,
      deviceId: 'iphone-b',
      database: dbB,
      syncDatabase: syncB,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });
    expect(secondRun.pushedUpserts).toBe(0);
    expect(secondRun.pulledUpserts).toBe(0);
    expect(secondRun.conflictCount).toBe(0);
  });

  it('3. flags genuine app-settings conflict when functional preference differs and resolves safely', async () => {
    const dbB = createAppDb('settings-real-conflict');
    const syncB = createSyncDb('settings-real-conflict');
    const remote = new InMemorySyncRemoteAdapter();
    const uid = 'uid-settings-pref';

    remote.seedDoc(uid, 'settings', 'app-settings', {
      id: 'app-settings',
      locale: 'th-TH',
      calendarEra: 'CE',
      weekStartsOn: 1,
      timezone: 'Asia/Bangkok',
      schemaVersion: 3,
      themePreference: 'warm-light',
      notificationsEnabled: false,
      notificationLeadDays: 1,
      createdAt: '2026-12-05T02:08:53.824Z',
      updatedAt: '2026-12-05T03:42:29.755Z',
    });

    await bootstrapDatabase(dbB); // calendarEra = 'BE'

    const syncRes = await runTwoWaySync({
      uid,
      deviceId: 'dev-b',
      database: dbB,
      syncDatabase: syncB,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });
    expect(syncRes.status).toBe('conflict');
    expect(syncRes.conflictCount).toBe(1);

    await resolveSyncConflict({
      uid,
      deviceId: 'dev-b',
      conflictKey: makeConflictKey(uid, 'settings', 'app-settings'),
      choice: 'keep_remote',
      database: dbB,
      syncDatabase: syncB,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });

    expect((await dbB.settings.get('app-settings'))?.calendarEra).toBe('CE');
    expect(await syncB.conflicts.count()).toBe(0);
  });

  it('4 & 5. records offline mutations into coalesced outbox, ignores rolled-back transactions, suppresses pull echoes, and flushes cleanly', async () => {
    const dbA = createAppDb('outbox-a');
    const syncA = createSyncDb('outbox-a');
    const remote = new InMemorySyncRemoteAdapter();
    const uid = 'uid-outbox';

    await bootstrapDatabase(dbA);

    const capturedEvents: LocalMutationEvent[] = [];
    const detach = attachLocalMutationHooks(dbA, (events) => {
      capturedEvents.push(...events);
      void enqueueLocalMutations({
        uid,
        events,
        database: dbA,
        syncDatabase: syncA,
      });
    });

    // Repeated edits to same task coalesce to 1 outbox entry
    await createTask({ id: 't-off', title: 'ฉบับที่ 1' }, dbA);
    await updateTask('t-off', { title: 'ฉบับที่ 2' }, dbA);
    await updateTask('t-off', { title: 'ฉบับที่ 3' }, dbA);
    await flushHooks();

    const outboxBeforeRollback = await syncA.outbox.where('uid').equals(uid).toArray();
    expect(outboxBeforeRollback).toHaveLength(1);
    expect(outboxBeforeRollback[0].action).toBe('upsert');
    expect(outboxBeforeRollback[0].payload?.title).toBe('ฉบับที่ 3');

    // Rolled-back transaction must NOT emit or enqueue anything
    const eventsCountBeforeAbort = capturedEvents.length;
    await expect(
      dbA.transaction('rw', dbA.tasks, async () => {
        await dbA.tasks.add({
          id: 't-abort',
          title: 'ไม่ควรถูกส่ง',
          category: 'homework',
          status: 'todo',
          priority: 'low',
          orderIndex: 9,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        throw new Error('forced abort');
      }),
    ).rejects.toThrow('forced abort');
    await flushHooks();
    expect(capturedEvents).toHaveLength(eventsCountBeforeAbort);

    // Seed an extra remote doc so runTwoWaySync performs a pull INSIDE the hooked DB
    remote.seedDoc(uid, 'tasks', 't-remote-new', {
      id: 't-remote-new',
      title: 'งานจากอีกเครื่อง',
      category: 'exam',
      status: 'todo',
      priority: 'high',
      orderIndex: 2,
      createdAt: '2026-12-05T01:00:00.000Z',
      updatedAt: '2026-12-05T01:00:00.000Z',
    });

    const eventsBeforeSync = capturedEvents.length;
    const syncRes = await runTwoWaySync({
      uid,
      deviceId: 'dev-a',
      database: dbA,
      syncDatabase: syncA,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });
    await flushHooks();

    expect(syncRes.status).toBe('synced');
    expect(syncRes.pushedUpserts).toBe(2); // app-settings + t-off
    expect(syncRes.pulledUpserts).toBe(1); // t-remote-new
    // Remote pull inside markRemoteSyncTransaction caused ZERO echo hook events
    expect(capturedEvents).toHaveLength(eventsBeforeSync);
    // Outbox flushed completely
    expect(await syncA.outbox.count()).toBe(0);

    detach();
  });

  it('6. propagates deletions via tombstones without resurrecting deleted tasks or subtasks on peer devices', async () => {
    const dbA = createAppDb('tomb-a');
    const syncA = createSyncDb('tomb-a');
    const dbB = createAppDb('tomb-b');
    const syncB = createSyncDb('tomb-b');
    const remote = new InMemorySyncRemoteAdapter();
    const uid = 'uid-tombstone';

    await seedSevenTables(dbA);
    await runTwoWaySync({
      uid,
      deviceId: 'dev-a',
      database: dbA,
      syncDatabase: syncA,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });
    await runTwoWaySync({
      uid,
      deviceId: 'dev-b',
      database: dbB,
      syncDatabase: syncB,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });

    // Device A deletes task-1 (cascades subtask-1)
    await deleteTask('task-1', dbA);

    const pushDeleteRes = await runTwoWaySync({
      uid,
      deviceId: 'dev-a',
      database: dbA,
      syncDatabase: syncA,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });
    expect(pushDeleteRes.pushedDeletes).toBe(2);
    expect(remote.getDoc(uid, 'tasks', 'task-1')?._deleted).toBe(true);
    expect(remote.getDoc(uid, 'subtasks', 'subtask-1')?._deleted).toBe(true);

    // Device B pulls tombstones & deletes locally
    const pullDeleteRes = await runTwoWaySync({
      uid,
      deviceId: 'dev-b',
      database: dbB,
      syncDatabase: syncB,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });
    expect(pullDeleteRes.pulledDeletes).toBe(2);
    expect(await getAllTasks(dbB)).toHaveLength(0);
    expect(await getAllSubtasks(dbB)).toHaveLength(0);

    // Syncing again does NOT resurrect deleted items
    const resyncB = await runTwoWaySync({
      uid,
      deviceId: 'dev-b',
      database: dbB,
      syncDatabase: syncB,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });
    expect(resyncB.pushedUpserts).toBe(0);
    expect(resyncB.pulledUpserts).toBe(0);
    expect(await getAllTasks(dbB)).toHaveLength(0);
  });

  it('7. detects concurrent Edit-vs-Edit conflicts and supports both keep_local and keep_remote resolutions', async () => {
    const dbA = createAppDb('edit-conflict-a');
    const syncA = createSyncDb('edit-conflict-a');
    const dbB = createAppDb('edit-conflict-b');
    const syncB = createSyncDb('edit-conflict-b');
    const remote = new InMemorySyncRemoteAdapter();
    const uid = 'uid-edit-conflict';

    await seedSevenTables(dbA);
    await runTwoWaySync({
      uid,
      deviceId: 'dev-a',
      database: dbA,
      syncDatabase: syncA,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });
    await runTwoWaySync({
      uid,
      deviceId: 'dev-b',
      database: dbB,
      syncDatabase: syncB,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });

    // Device A edits task-1 and syncs first
    await updateTask('task-1', { title: 'เวอร์ชันจาก A' }, dbA);
    await runTwoWaySync({
      uid,
      deviceId: 'dev-a',
      database: dbA,
      syncDatabase: syncA,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });

    // Offline Device B independently edits task-1
    await updateTask('task-1', { title: 'เวอร์ชันจาก B' }, dbB);
    const conflictRes = await runTwoWaySync({
      uid,
      deviceId: 'dev-b',
      database: dbB,
      syncDatabase: syncB,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });
    expect(conflictRes.status).toBe('conflict');
    expect(conflictRes.conflictCount).toBe(1);
    // Both versions preserved intact
    expect(remote.getDoc(uid, 'tasks', 'task-1')?.title).toBe('เวอร์ชันจาก A');
    expect((await getAllTasks(dbB))[0].title).toBe('เวอร์ชันจาก B');

    // Resolve choosing keep_local -> pushes B's version to cloud
    await resolveSyncConflict({
      uid,
      deviceId: 'dev-b',
      conflictKey: makeConflictKey(uid, 'tasks', 'task-1'),
      choice: 'keep_local',
      database: dbB,
      syncDatabase: syncB,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });
    expect(remote.getDoc(uid, 'tasks', 'task-1')?.title).toBe('เวอร์ชันจาก B');
    expect(await syncB.conflicts.count()).toBe(0);

    // Create a second conflict on milestone ms-1 and resolve choosing keep_remote
    await updateAppSettings({ calendarEra: 'CE' }, dbA);
    await runTwoWaySync({
      uid,
      deviceId: 'dev-a',
      database: dbA,
      syncDatabase: syncA,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });
    await updateAppSettings({ themePreference: 'soft-neutral' }, dbB);
    const secondConflict = await runTwoWaySync({
      uid,
      deviceId: 'dev-b',
      database: dbB,
      syncDatabase: syncB,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });
    expect(secondConflict.conflictCount).toBe(1);

    await resolveSyncConflict({
      uid,
      deviceId: 'dev-b',
      conflictKey: makeConflictKey(uid, 'settings', 'app-settings'),
      choice: 'keep_remote',
      database: dbB,
      syncDatabase: syncB,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });
    const settingsB = await dbB.settings.get('app-settings');
    expect(settingsB?.calendarEra).toBe('CE');
    expect(settingsB?.themePreference).toBe('warm-light');
  });

  it('8. detects Delete-vs-Edit conflicts in both directions and resolves safely', async () => {
    const dbA = createAppDb('del-edit-a');
    const syncA = createSyncDb('del-edit-a');
    const dbB = createAppDb('del-edit-b');
    const syncB = createSyncDb('del-edit-b');
    const remote = new InMemorySyncRemoteAdapter();
    const uid = 'uid-del-edit';

    await seedSevenTables(dbA);
    await createTask({ id: 'task-2', title: 'งานที่สอง' }, dbA);
    await runTwoWaySync({
      uid,
      deviceId: 'dev-a',
      database: dbA,
      syncDatabase: syncA,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });
    await runTwoWaySync({
      uid,
      deviceId: 'dev-b',
      database: dbB,
      syncDatabase: syncB,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });

    // Direction 1: Device A deletes task-2; Device B edits task-2 locally
    await deleteTask('task-2', dbA);
    await runTwoWaySync({
      uid,
      deviceId: 'dev-a',
      database: dbA,
      syncDatabase: syncA,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });
    await updateTask('task-2', { title: 'แก้ไขจาก B ก่อนรู้ว่าถูกลบ' }, dbB);

    const res1 = await runTwoWaySync({
      uid,
      deviceId: 'dev-b',
      database: dbB,
      syncDatabase: syncB,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });
    expect(res1.status).toBe('conflict');
    const c1 = await syncB.conflicts.get(makeConflictKey(uid, 'tasks', 'task-2'));
    expect(c1?.remoteDeleted).toBe(true);
    expect(c1?.localDeleted).toBe(false);

    // Resolve keeping B's local version (revives cleanly)
    await resolveSyncConflict({
      uid,
      deviceId: 'dev-b',
      conflictKey: makeConflictKey(uid, 'tasks', 'task-2'),
      choice: 'keep_local',
      database: dbB,
      syncDatabase: syncB,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });
    expect(remote.getDoc(uid, 'tasks', 'task-2')?._deleted).toBeUndefined();
    expect(remote.getDoc(uid, 'tasks', 'task-2')?.title).toBe(
      'แก้ไขจาก B ก่อนรู้ว่าถูกลบ',
    );

    // Direction 2: Device A edits task-1; Device B deletes task-1 offline
    await updateTask('task-1', { title: 'A แก้ไว้สำคัญ' }, dbA);
    await runTwoWaySync({
      uid,
      deviceId: 'dev-a',
      database: dbA,
      syncDatabase: syncA,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });
    await deleteTask('task-1', dbB);

    const res2 = await runTwoWaySync({
      uid,
      deviceId: 'dev-b',
      database: dbB,
      syncDatabase: syncB,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });
    expect(res2.status).toBe('conflict');
    const c2 = await syncB.conflicts.get(makeConflictKey(uid, 'tasks', 'task-1'));
    expect(c2?.localDeleted).toBe(true);
    expect(c2?.remoteDeleted).toBe(false);

    // Resolve accepting remote edit back into Device B
    await resolveSyncConflict({
      uid,
      deviceId: 'dev-b',
      conflictKey: makeConflictKey(uid, 'tasks', 'task-1'),
      choice: 'keep_remote',
      database: dbB,
      syncDatabase: syncB,
      remoteAdapter: remote,
      getActiveUid: () => uid,
    });
    expect((await getAllTasks(dbB)).find((t) => t.id === 'task-1')?.title).toBe(
      'A แก้ไว้สำคัญ',
    );
  });

  it('9 & 10. enforces UID safety during sign-out/switch and handles network/permission errors while keeping outbox & local DB intact', async () => {
    const dbA = createAppDb('errors-a');
    const syncA = createSyncDb('errors-a');
    const remote = new InMemorySyncRemoteAdapter();
    const uid = 'uid-sec';

    await seedSevenTables(dbA);

    // Sign-out mid-sync after fetchAllCollections before commitWrites
    let activeUid: string | null = uid;
    remote.fetchHook = () => {
      activeUid = null;
    };
    const signoutRes = await runTwoWaySync({
      uid,
      deviceId: 'dev-a',
      database: dbA,
      syncDatabase: syncA,
      remoteAdapter: remote,
      getActiveUid: () => activeUid,
    });
    expect(signoutRes.status).toBe('interrupted');
    expect(signoutRes.error?.category).toBe('unauthenticated');
    expect(remote.commitCalls).toHaveLength(0);

    // UID mismatch check
    activeUid = uid;
    remote.fetchHook = () => {
      activeUid = 'different-uid';
    };
    const mismatchRes = await runTwoWaySync({
      uid,
      deviceId: 'dev-a',
      database: dbA,
      syncDatabase: syncA,
      remoteAdapter: remote,
      getActiveUid: () => activeUid,
    });
    expect(mismatchRes.status).toBe('interrupted');
    expect(mismatchRes.error?.category).toBe('auth_changed');
    expect(remote.commitCalls).toHaveLength(0);

    // Network failure retains outbox entries & preserves local DB
    activeUid = uid;
    remote.fetchHook = undefined;
    await enqueueLocalMutations({
      uid,
      events: [{ table: 'tasks', recordId: 'task-1', action: 'upsert' }],
      database: dbA,
      syncDatabase: syncA,
    });
    remote.commitHook = () => {
      throw Object.assign(new Error('network lost'), { code: 'unavailable' });
    };
    const netErrRes = await runTwoWaySync({
      uid,
      deviceId: 'dev-a',
      database: dbA,
      syncDatabase: syncA,
      remoteAdapter: remote,
      getActiveUid: () => activeUid,
    });
    expect(netErrRes.status).toBe('interrupted');
    expect(netErrRes.error?.category).toBe('network');
    expect(await syncA.outbox.count()).toBe(1);

    // Permission-denied maps cleanly to non-retryable error
    remote.commitHook = () => {
      throw Object.assign(new Error('permission denied'), {
        code: 'permission-denied',
      });
    };
    const permRes = await runTwoWaySync({
      uid,
      deviceId: 'dev-a',
      database: dbA,
      syncDatabase: syncA,
      remoteAdapter: remote,
      getActiveUid: () => activeUid,
    });
    expect(permRes.status).toBe('error');
    expect(permRes.error?.category).toBe('permission_denied');
    expect(permRes.error?.retryable).toBe(false);

    // Local records remain completely safe across all failures
    expect((await getAllMilestones(dbA)).map((m) => m.id)).toEqual(['ms-1']);
    expect((await getAllProjects({ includeArchived: true }, dbA)).map((p) => p.id)).toEqual([
      'proj-1',
    ]);
  });
});
