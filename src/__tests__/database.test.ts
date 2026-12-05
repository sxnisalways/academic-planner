import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AcademicPlannerDatabase,
  APP_SETTINGS_ID,
  bootstrapDatabase,
  getAppSettings,
  getDatabaseStoreCounts,
  getTasksForDate,
  getTasksInDateRange,
  getUpcomingDeadlines,
} from '@/database';

const createdDatabases: AcademicPlannerDatabase[] = [];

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
    expect(second.createdAt).toBe(first.createdAt);

    const counts = await getDatabaseStoreCounts(testDb);
    expect(counts).toEqual({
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
});
