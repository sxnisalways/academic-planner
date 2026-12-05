import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AcademicPlannerDatabase,
  APP_SETTINGS_ID,
  bootstrapDatabase,
  createSemester,
  DATABASE_SCHEMA_VERSION,
  getAppSettings,
  getCurrentSemester,
  getDatabaseStoreCounts,
  getSemesterById,
  getSemesters,
  getSubjectsBySemesterId,
  getTasksByStatus,
  getTasksForDate,
  getTasksInDateRange,
  getUpcomingDeadlines,
} from '@/database';

const createdDatabases: Dexie[] = [];

function createTestDatabase(suffix: string): AcademicPlannerDatabase {
  const dbName = `AcademicPlannerTest_${suffix}_${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
  const testDb = new AcademicPlannerDatabase(dbName);
  createdDatabases.push(testDb);
  return testDb;
}

afterEach(async () => {
  while (createdDatabases.length > 0) {
    const testDb = createdDatabases.pop();
    if (testDb) {
      await testDb.delete();
    }
  }
});

describe('AcademicPlannerDatabase IndexedDB foundation', () => {
  it('bootstraps default Thai / B.E. / Monday / Asia/Bangkok settings idempotently without mock data', async () => {
    const testDb = createTestDatabase('bootstrap');

    const first = await bootstrapDatabase(testDb);
    const second = await bootstrapDatabase(testDb);

    expect(first.id).toBe(APP_SETTINGS_ID);
    expect(first.locale).toBe('th-TH');
    expect(first.calendarEra).toBe('BE');
    expect(first.weekStartsOn).toBe(1);
    expect(first.timezone).toBe('Asia/Bangkok');
    expect(first.schemaVersion).toBe(DATABASE_SCHEMA_VERSION);
    expect(second.createdAt).toBe(first.createdAt);

    const counts = await getDatabaseStoreCounts(testDb);
    expect(counts).toEqual({
      semesters: 0,
      subjects: 0,
      projects: 0,
      milestones: 0,
      tasks: 0,
      subtasks: 0,
      settings: 1,
    });
  });

  it('persists academic records automatically across close and reopen', async () => {
    const testDb = createTestDatabase('persistence');
    const dbName = testDb.name;
    await bootstrapDatabase(testDb);

    const now = '2026-12-05T00:00:00.000Z';

    await testDb.subjects.add({
      id: 'sub-1',
      code: 'CS101',
      name: 'โครงสร้างข้อมูล',
      color: 'sage',
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    });

    await testDb.projects.add({
      id: 'proj-1',
      title: 'โครงงานจบการศึกษา',
      subjectId: 'sub-1',
      status: 'active',
      priority: 'high',
      dueDate: '2026-12-20',
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    });

    await testDb.milestones.add({
      id: 'ms-1',
      projectId: 'proj-1',
      title: 'ส่งบทที่ 1–3',
      dueDate: '2026-12-10',
      status: 'in_progress',
      orderIndex: 0,
      createdAt: now,
      updatedAt: now,
    });

    await testDb.tasks.bulkAdd([
      {
        id: 'task-today',
        title: 'แบบฝึกหัดท้ายบทที่ 4',
        category: 'homework',
        status: 'todo',
        priority: 'medium',
        subjectId: 'sub-1',
        dueDate: '2026-12-05',
        dueTime: '23:59',
        orderIndex: 0,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'task-scheduled-today',
        title: 'ทบทวนสไลด์เลกเชอร์',
        category: 'reading',
        status: 'in_progress',
        priority: 'low',
        subjectId: 'sub-1',
        scheduledDate: '2026-12-05',
        dueDate: '2026-12-08',
        orderIndex: 1,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'task-no-due',
        title: 'รวบรวมเอกสารอ้างอิงเพิ่มเติม',
        category: 'other',
        status: 'todo',
        priority: 'low',
        orderIndex: 2,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'task-done-future',
        title: 'ส่งหัวข้อโครงงาน',
        category: 'assignment',
        status: 'done',
        priority: 'high',
        dueDate: '2026-12-09',
        orderIndex: 3,
        completedAt: now,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    await testDb.subtasks.add({
      id: 'subtask-1',
      taskId: 'task-today',
      title: 'ทำข้อ 1–5',
      isCompleted: false,
      orderIndex: 0,
      createdAt: now,
      updatedAt: now,
    });

    // Close and reopen a fresh instance pointing at the same IndexedDB name
    testDb.close();
    const reopenedDb = new AcademicPlannerDatabase(dbName);
    createdDatabases.push(reopenedDb);

    const settings = await getAppSettings(reopenedDb);
    expect(settings?.timezone).toBe('Asia/Bangkok');

    const counts = await getDatabaseStoreCounts(reopenedDb);
    expect(counts).toEqual({
      semesters: 0,
      subjects: 1,
      projects: 1,
      milestones: 1,
      tasks: 4,
      subtasks: 1,
      settings: 1,
    });

    const todayTasks = await getTasksForDate('2026-12-05', reopenedDb);
    expect(todayTasks.map((t) => t.id)).toEqual([
      'task-today',
      'task-scheduled-today',
    ]);

    const weekTasks = await getTasksInDateRange(
      '2026-11-30',
      '2026-12-06',
      reopenedDb,
    );
    expect(weekTasks.map((t) => t.id)).toEqual(['task-today']);

    const upcoming = await getUpcomingDeadlines('2026-12-05', 10, reopenedDb);
    // Excludes task-no-due (no dueDate) and task-done-future (status === 'done')
    expect(upcoming.tasks.map((t) => t.id)).toEqual([
      'task-today',
      'task-scheduled-today',
    ]);
    expect(upcoming.milestones.map((m) => m.id)).toEqual(['ms-1']);
  });

  it('creates and retrieves semesters across reopen while keeping a single current semester', async () => {
    const testDb = createTestDatabase('semesters');
    const dbName = testDb.name;
    await bootstrapDatabase(testDb);

    const archivedSem = await createSemester(
      {
        id: 'sem-2568-1',
        name: '1/2568',
        academicYear: 2568,
        term: '1',
        startDate: '2025-06-16',
        endDate: '2025-10-15',
        isCurrent: false,
        isArchived: true,
      },
      testDb,
    );

    const prevCurrent = await createSemester(
      {
        id: 'sem-2568-2',
        name: '2/2568',
        academicYear: 2568,
        term: '2',
        startDate: '2025-11-03',
        endDate: '2026-03-15',
        isCurrent: true,
      },
      testDb,
    );

    const newCurrent = await createSemester(
      {
        id: 'sem-2569-1',
        name: '1/2569',
        academicYear: 2569,
        term: '1',
        startDate: '2026-06-15',
        endDate: '2026-10-16',
        isCurrent: true,
      },
      testDb,
    );

    expect(archivedSem.isArchived).toBe(true);
    expect(prevCurrent.isCurrent).toBe(true);
    expect(newCurrent.isCurrent).toBe(true);

    testDb.close();
    const reopenedDb = new AcademicPlannerDatabase(dbName);
    createdDatabases.push(reopenedDb);

    const fetchedById = await getSemesterById('sem-2568-2', reopenedDb);
    expect(fetchedById?.isCurrent).toBe(false);
    expect(fetchedById?.name).toBe('2/2568');

    const activeSemesters = await getSemesters({}, reopenedDb);
    expect(activeSemesters.map((s) => s.id)).toEqual([
      'sem-2569-1',
      'sem-2568-2',
    ]);

    const allSemesters = await getSemesters({ includeArchived: true }, reopenedDb);
    expect(allSemesters.map((s) => s.id)).toEqual([
      'sem-2569-1',
      'sem-2568-2',
      'sem-2568-1',
    ]);

    const current = await getCurrentSemester(reopenedDb);
    expect(current?.id).toBe('sem-2569-1');
  });

  it('links subjects to semesters via semesterId and retrieves them cleanly', async () => {
    const testDb = createTestDatabase('subject-semester');
    await bootstrapDatabase(testDb);
    const now = '2026-12-05T00:00:00.000Z';

    const sem1 = await createSemester(
      {
        id: 'sem-1',
        name: '1/2569',
        academicYear: 2569,
        term: '1',
        isCurrent: true,
      },
      testDb,
    );
    const sem2 = await createSemester(
      {
        id: 'sem-2',
        name: '2/2569',
        academicYear: 2569,
        term: '2',
      },
      testDb,
    );

    await testDb.subjects.bulkAdd([
      {
        id: 'sub-b',
        code: 'CS202',
        name: 'อัลกอริทึม',
        semesterId: sem1.id,
        color: 'sky',
        isArchived: false,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'sub-a',
        code: 'CS101',
        name: 'โครงสร้างข้อมูล',
        semesterId: sem1.id,
        color: 'sage',
        isArchived: false,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'sub-c',
        code: 'GEN111',
        name: 'ทักษะการสื่อสาร',
        semesterId: sem2.id,
        color: 'lavender',
        isArchived: false,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'sub-unassigned',
        code: 'FREE01',
        name: 'วิชาเลือกอิสระ',
        color: 'stone',
        isArchived: false,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const sem1Subjects = await getSubjectsBySemesterId(sem1.id, testDb);
    expect(sem1Subjects.map((s) => s.code)).toEqual(['CS101', 'CS202']);

    const sem2Subjects = await getSubjectsBySemesterId(sem2.id, testDb);
    expect(sem2Subjects.map((s) => s.code)).toEqual(['GEN111']);

    const counts = await getDatabaseStoreCounts(testDb);
    expect(counts.semesters).toBe(2);
    expect(counts.subjects).toBe(4);
  });

  it('supports waiting task status and preserves distinct scheduling fields', async () => {
    const testDb = createTestDatabase('waiting-tasks');
    await bootstrapDatabase(testDb);
    const now = '2026-12-05T00:00:00.000Z';

    await testDb.tasks.bulkAdd([
      {
        id: 'task-todo',
        title: 'อ่านบทที่ 2',
        category: 'reading',
        status: 'todo',
        priority: 'low',
        dueDate: '2026-12-10',
        orderIndex: 0,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'task-in-progress',
        title: 'เขียนโค้ดแล็บ 3',
        category: 'homework',
        status: 'in_progress',
        priority: 'medium',
        dueDate: '2026-12-09',
        orderIndex: 1,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'task-waiting',
        title: 'รออาจารย์ตรวจร่างรายงานกลุ่ม',
        category: 'assignment',
        status: 'waiting',
        priority: 'high',
        scheduledDate: '2026-12-06',
        dueDate: '2026-12-12',
        dueTime: '17:00',
        orderIndex: 2,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'task-done',
        title: 'ส่งแบบสอบถาม',
        category: 'other',
        status: 'done',
        priority: 'low',
        dueDate: '2026-12-07',
        orderIndex: 3,
        completedAt: now,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const waitingTasks = await getTasksByStatus('waiting', testDb);
    expect(waitingTasks).toHaveLength(1);
    expect(waitingTasks[0].id).toBe('task-waiting');
    expect(waitingTasks[0].scheduledDate).toBe('2026-12-06');
    expect(waitingTasks[0].dueDate).toBe('2026-12-12');
    expect(waitingTasks[0].dueTime).toBe('17:00');

    const scheduledDayTasks = await getTasksForDate('2026-12-06', testDb);
    expect(scheduledDayTasks.map((t) => t.id)).toEqual(['task-waiting']);

    const dueDayTasks = await getTasksForDate('2026-12-12', testDb);
    expect(dueDayTasks.map((t) => t.id)).toEqual(['task-waiting']);

    const upcoming = await getUpcomingDeadlines('2026-12-05', 10, testDb);
    expect(upcoming.tasks.map((t) => t.id)).toEqual([
      'task-in-progress',
      'task-todo',
      'task-waiting',
    ]);
  });

  it('safely migrates v1 databases to v2, normalizing legacy subject semesters without losing existing records', async () => {
    const dbName = `AcademicPlannerTest_migrate_${Date.now()}_${Math.random()
      .toString(36)
      .slice(2, 8)}`;

    // 1. Seed a genuine v1 Dexie database
    const legacyDb = new Dexie(dbName);
    createdDatabases.push(legacyDb);
    legacyDb.version(1).stores({
      subjects: 'id, code, name, semester, updatedAt',
      projects: 'id, subjectId, status, dueDate, updatedAt',
      milestones: 'id, projectId, status, dueDate, [projectId+orderIndex]',
      tasks:
        'id, subjectId, projectId, milestoneId, status, category, priority, dueDate, scheduledDate, [status+dueDate], updatedAt',
      subtasks: 'id, taskId, [taskId+orderIndex]',
      settings: 'id',
    });
    await legacyDb.open();

    const createdAt = '2026-11-01T08:00:00.000Z';
    const lastBackupAt = '2026-12-01T10:00:00.000Z';

    await legacyDb.table('settings').put({
      id: APP_SETTINGS_ID,
      locale: 'th-TH',
      calendarEra: 'BE',
      weekStartsOn: 1,
      timezone: 'Asia/Bangkok',
      schemaVersion: 1,
      lastBackupAt,
      createdAt,
      updatedAt: createdAt,
    });

    await legacyDb.table('subjects').bulkAdd([
      {
        id: 'legacy-sub-1',
        code: 'CS101',
        name: 'การเขียนโปรแกรมเบื้องต้น',
        semester: '1/2569',
        color: 'sage',
        isArchived: false,
        createdAt,
        updatedAt: createdAt,
      },
      {
        id: 'legacy-sub-2',
        code: 'MA102',
        name: 'แคลคูลัส 1',
        semester: '1/2569',
        color: 'sky',
        isArchived: false,
        createdAt,
        updatedAt: createdAt,
      },
      {
        id: 'legacy-sub-3',
        code: 'EN201',
        name: 'ภาษาอังกฤษเชิงวิชาการ',
        semester: '2/2568',
        color: 'peach',
        isArchived: true,
        createdAt,
        updatedAt: createdAt,
      },
      {
        id: 'legacy-sub-4',
        code: 'ACT001',
        name: 'กิจกรรมเสริมหลักสูตร',
        color: 'stone',
        isArchived: false,
        createdAt,
        updatedAt: createdAt,
      },
    ]);

    await legacyDb.table('projects').add({
      id: 'legacy-proj-1',
      title: 'โครงงานพัฒนาเว็บ',
      subjectId: 'legacy-sub-1',
      status: 'active',
      priority: 'high',
      dueDate: '2026-12-22',
      isArchived: false,
      createdAt,
      updatedAt: createdAt,
    });

    await legacyDb.table('milestones').add({
      id: 'legacy-ms-1',
      projectId: 'legacy-proj-1',
      title: 'ออกแบบสถาปัตยกรรม',
      dueDate: '2026-12-10',
      status: 'completed',
      orderIndex: 0,
      completedAt: createdAt,
      createdAt,
      updatedAt: createdAt,
    });

    await legacyDb.table('tasks').bulkAdd([
      {
        id: 'legacy-task-1',
        title: 'แบบฝึกหัด Loop & Array',
        category: 'homework',
        status: 'todo',
        priority: 'medium',
        subjectId: 'legacy-sub-1',
        scheduledDate: '2026-12-06',
        dueDate: '2026-12-08',
        dueTime: '23:59',
        orderIndex: 0,
        createdAt,
        updatedAt: createdAt,
      },
      {
        id: 'legacy-task-2',
        title: 'สรุปบทความ',
        category: 'reading',
        status: 'done',
        priority: 'low',
        subjectId: 'legacy-sub-3',
        orderIndex: 1,
        completedAt: createdAt,
        createdAt,
        updatedAt: createdAt,
      },
    ]);

    await legacyDb.table('subtasks').add({
      id: 'legacy-subtask-1',
      taskId: 'legacy-task-1',
      title: 'เขียนฟังก์ชันทดสอบ',
      isCompleted: true,
      orderIndex: 0,
      completedAt: createdAt,
      createdAt,
      updatedAt: createdAt,
    });

    legacyDb.close();

    // 2. Open with v2 AcademicPlannerDatabase and run bootstrap
    const migratedDb = new AcademicPlannerDatabase(dbName);
    createdDatabases.push(migratedDb);
    await bootstrapDatabase(migratedDb);

    expect(migratedDb.verno).toBe(3);

    const settings = await getAppSettings(migratedDb);
    expect(settings?.schemaVersion).toBe(3);
    expect(settings?.themePreference).toBe('warm-light');
    expect(settings?.notificationsEnabled).toBe(false);
    expect(settings?.notificationLeadDays).toBe(1);
    expect(settings?.lastBackupAt).toBe(lastBackupAt);
    expect(settings?.createdAt).toBe(createdAt);
    expect(settings?.calendarEra).toBe('BE');
    expect(settings?.timezone).toBe('Asia/Bangkok');

    const counts = await getDatabaseStoreCounts(migratedDb);
    expect(counts).toEqual({
      semesters: 2,
      subjects: 4,
      projects: 1,
      milestones: 1,
      tasks: 2,
      subtasks: 1,
      settings: 1,
    });

    const semesters = await getSemesters({ includeArchived: true }, migratedDb);
    const sem2569 = semesters.find((s) => s.name === '1/2569');
    const sem2568 = semesters.find((s) => s.name === '2/2568');

    expect(sem2569).toBeDefined();
    expect(sem2569?.academicYear).toBe(2569);
    expect(sem2569?.term).toBe('1');

    expect(sem2568).toBeDefined();
    expect(sem2568?.academicYear).toBe(2568);
    expect(sem2568?.term).toBe('2');

    // Verify shared semesterId and preserved legacy fields
    const sub1 = await migratedDb.subjects.get('legacy-sub-1');
    const sub2 = await migratedDb.subjects.get('legacy-sub-2');
    const sub3 = await migratedDb.subjects.get('legacy-sub-3');
    const sub4 = await migratedDb.subjects.get('legacy-sub-4');

    expect(sub1?.semesterId).toBe(sem2569?.id);
    expect(sub1?.semester).toBe('1/2569');
    expect(sub2?.semesterId).toBe(sem2569?.id);
    expect(sub2?.semester).toBe('1/2569');
    expect(sub3?.semesterId).toBe(sem2568?.id);
    expect(sub3?.semester).toBe('2/2568');
    expect(sub3?.isArchived).toBe(true);
    expect(sub4?.semesterId).toBeUndefined();

    const linked2569Subjects = await getSubjectsBySemesterId(
      sem2569!.id,
      migratedDb,
    );
    expect(linked2569Subjects.map((s) => s.id)).toEqual([
      'legacy-sub-1',
      'legacy-sub-2',
    ]);

    // Verify all projects, milestones, tasks, and subtasks remain intact (plus v3 project.semesterId backfill)
    const preservedProject = await migratedDb.projects.get('legacy-proj-1');
    const preservedMilestone = await migratedDb.milestones.get('legacy-ms-1');
    const preservedTask1 = await migratedDb.tasks.get('legacy-task-1');
    const preservedSubtask = await migratedDb.subtasks.get('legacy-subtask-1');

    expect(preservedProject?.title).toBe('โครงงานพัฒนาเว็บ');
    expect(preservedProject?.semesterId).toBe(sem2569?.id);
    expect(preservedMilestone?.title).toBe('ออกแบบสถาปัตยกรรม');
    expect(preservedTask1?.scheduledDate).toBe('2026-12-06');
    expect(preservedTask1?.dueDate).toBe('2026-12-08');
    expect(preservedTask1?.dueTime).toBe('23:59');
    expect(preservedSubtask?.isCompleted).toBe(true);
  });

  it('safely migrates v2 databases to v3, backfilling project.semesterId and settings defaults without data loss', async () => {
    const dbName = `AcademicPlannerTest_v2_to_v3_${Date.now()}_${Math.random()
      .toString(36)
      .slice(2, 8)}`;

    const v2Db = new Dexie(dbName);
    createdDatabases.push(v2Db);
    v2Db.version(1).stores({
      subjects: 'id, code, name, semester, updatedAt',
      projects: 'id, subjectId, status, dueDate, updatedAt',
      milestones: 'id, projectId, status, dueDate, [projectId+orderIndex]',
      tasks:
        'id, subjectId, projectId, milestoneId, status, category, priority, dueDate, scheduledDate, [status+dueDate], updatedAt',
      subtasks: 'id, taskId, [taskId+orderIndex]',
      settings: 'id',
    });
    v2Db.version(2).stores({
      semesters:
        'id, academicYear, term, [academicYear+term], startDate, endDate, updatedAt',
      subjects: 'id, code, name, semesterId, semester, updatedAt',
      projects: 'id, subjectId, status, dueDate, updatedAt',
      milestones: 'id, projectId, status, dueDate, [projectId+orderIndex]',
      tasks:
        'id, subjectId, projectId, milestoneId, status, category, priority, dueDate, scheduledDate, [status+dueDate], updatedAt',
      subtasks: 'id, taskId, [taskId+orderIndex]',
      settings: 'id',
    });
    await v2Db.open();

    const now = '2026-12-01T00:00:00.000Z';
    await v2Db.table('settings').put({
      id: APP_SETTINGS_ID,
      locale: 'th-TH',
      calendarEra: 'BE',
      weekStartsOn: 1,
      timezone: 'Asia/Bangkok',
      schemaVersion: 2,
      createdAt: now,
      updatedAt: now,
    });
    await v2Db.table('semesters').add({
      id: 'v2-sem-1',
      name: '1/2569',
      academicYear: 2569,
      term: '1',
      isCurrent: true,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    });
    await v2Db.table('subjects').add({
      id: 'v2-sub-1',
      code: 'CS101',
      name: 'โครงสร้างข้อมูล',
      semesterId: 'v2-sem-1',
      color: 'sage',
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    });
    await v2Db.table('projects').add({
      id: 'v2-proj-1',
      title: 'โครงงานเทอม 1',
      subjectId: 'v2-sub-1',
      status: 'active',
      priority: 'high',
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    });
    v2Db.close();

    const v3Db = new AcademicPlannerDatabase(dbName);
    createdDatabases.push(v3Db);
    await bootstrapDatabase(v3Db);

    expect(v3Db.verno).toBe(3);
    const settings = await getAppSettings(v3Db);
    expect(settings?.schemaVersion).toBe(3);
    expect(settings?.themePreference).toBe('warm-light');
    expect(settings?.notificationsEnabled).toBe(false);
    expect(settings?.notificationLeadDays).toBe(1);

    const project = await v3Db.projects.get('v2-proj-1');
    expect(project?.semesterId).toBe('v2-sem-1');
  });
});
