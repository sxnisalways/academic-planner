import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AcademicPlannerDatabase,
  bootstrapDatabase,
  createMilestone,
  createProject,
  createSemester,
  createSubject,
  createSubtask,
  createTask,
  deleteTask,
  getAllTasks,
  getSubtasksByTaskId,
  getTaskById,
  toggleTaskCompleted,
  updateTask,
} from '@/database';
import {
  createDefaultTaskFilterState,
  filterAndSortTasks,
  generateSmartPlanningInsights,
  getActiveTaskCountForDate,
  getCalendarDayEntries,
  getMonthCalendarGrid,
  getPlannerUpcomingItems,
  getTaskDeadlineBucket,
  getTasksForPlannerDay,
  isTaskOverdue,
  shiftMonth,
} from '@/utils';

const createdDatabases: AcademicPlannerDatabase[] = [];

function createTestDatabase(suffix: string): AcademicPlannerDatabase {
  const dbName = `AcademicPlannerTasksTest_${suffix}_${Date.now()}_${Math.random()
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

describe('Tasks CRUD, Planner deduplication, Calendar, Search/Filters, and Smart Planning', () => {
  it('supports full Task CRUD, Quick Add without subject/dueDate, completion toggle, and cascaded subtask cleanup', async () => {
    const testDb = createTestDatabase('crud');
    await bootstrapDatabase(testDb);

    const sem = await createSemester(
      { name: '1/2569', academicYear: 2569, term: '1', isCurrent: true },
      testDb,
    );
    const sub = await createSubject(
      { name: 'โครงสร้างข้อมูล', code: 'CS101', semesterId: sem.id, color: 'sage' },
      testDb,
    );

    // Quick Add style task with subject & dueDate
    const quickTask = await createTask(
      {
        title: 'แบบฝึกหัดบทที่ 5',
        subjectId: sub.id,
        dueDate: '2026-12-07',
        priority: 'high',
      },
      testDb,
    );
    expect(quickTask.status).toBe('todo');
    expect(quickTask.priority).toBe('high');

    // Task without subject or dueDate
    const standaloneTask = await createTask(
      {
        title: 'จัดระเบียบโน้ตเลกเชอร์',
        category: 'reading',
        priority: 'low',
        description: 'แยกโฟลเดอร์ตามสัปดาห์',
        links: [{ label: 'Drive', url: 'https://example.com/notes' }],
      },
      testDb,
    );
    expect(standaloneTask.subjectId).toBeUndefined();
    expect(standaloneTask.dueDate).toBeUndefined();
    expect(standaloneTask.links).toHaveLength(1);

    // Edit task status, priority, scheduledDate & unlink subject
    const updated = await updateTask(
      quickTask.id,
      {
        status: 'waiting',
        priority: 'medium',
        scheduledDate: '2026-12-06',
        dueTime: '23:59',
        subjectId: null,
      },
      testDb,
    );
    expect(updated.status).toBe('waiting');
    expect(updated.scheduledDate).toBe('2026-12-06');
    expect(updated.dueDate).toBe('2026-12-07');
    expect(updated.dueTime).toBe('23:59');
    expect(updated.subjectId).toBeUndefined();

    // Toggle completed
    const completed = await toggleTaskCompleted(quickTask.id, testDb);
    expect(completed.status).toBe('done');
    expect(completed.completedAt).toBeDefined();

    const reopened = await toggleTaskCompleted(quickTask.id, testDb);
    expect(reopened.status).toBe('todo');
    expect(reopened.completedAt).toBeUndefined();

    // Attach subtask and verify deleteTask cleans up child subtasks cleanly
    await createSubtask({ taskId: quickTask.id, title: 'ทำข้อ 1' }, testDb);
    expect(await getSubtasksByTaskId(quickTask.id, testDb)).toHaveLength(1);

    await deleteTask(quickTask.id, testDb);
    expect(await getTaskById(quickTask.id, testDb)).toBeUndefined();
    expect(await getSubtasksByTaskId(quickTask.id, testDb)).toHaveLength(0);
    expect(await getAllTasks(testDb)).toHaveLength(1);
  });

  it('calculates deadlines, avoids duplicates across Today and Upcoming, and generates rule-based insights', async () => {
    const testDb = createTestDatabase('planner-logic');
    await bootstrapDatabase(testDb);
    const todayIso = '2026-12-05';

    const overdueTask = await createTask(
      {
        id: 't-overdue',
        title: 'ส่งแล็บสัปดาห์ก่อน',
        dueDate: '2026-12-03',
        priority: 'high',
      },
      testDb,
    );
    const dueTodayNoSchedule = await createTask(
      {
        id: 't-due-today',
        title: 'ส่งแบบฝึกหัดวันนี้',
        dueDate: '2026-12-05',
        priority: 'medium',
      },
      testDb,
    );
    const scheduledTodayDueLater = await createTask(
      {
        id: 't-sched-today',
        title: 'ร่างรายงานล่วงหน้า',
        scheduledDate: '2026-12-05',
        dueDate: '2026-12-07',
        priority: 'medium',
      },
      testDb,
    );
    const futureTask = await createTask(
      {
        id: 't-future',
        title: 'เตรียมสอบปลายภาค',
        dueDate: '2026-12-15',
        priority: 'high',
      },
      testDb,
    );
    const doneTask = await createTask(
      {
        id: 't-done',
        title: 'ส่งหัวข้อเสร็จแล้ว',
        dueDate: '2026-12-05',
        status: 'done',
      },
      testDb,
    );

    expect(isTaskOverdue(overdueTask, todayIso)).toBe(true);
    expect(isTaskOverdue(doneTask, todayIso)).toBe(false);
    expect(getTaskDeadlineBucket(overdueTask, todayIso)).toBe('overdue');
    expect(getTaskDeadlineBucket(dueTodayNoSchedule, todayIso)).toBe('due_today');
    expect(getTaskDeadlineBucket(scheduledTodayDueLater, todayIso)).toBe(
      'due_soon',
    );
    expect(getTaskDeadlineBucket(futureTask, todayIso)).toBe('future');
    expect(getTaskDeadlineBucket(doneTask, todayIso)).toBe('completed');

    const allTasks = await getAllTasks(testDb);

    // Today section gets scheduledTodayDueLater & dueTodayNoSchedule (active) + doneTask (completed)
    const todaySlice = getTasksForPlannerDay(allTasks, todayIso);
    expect(todaySlice.active.map((t) => t.id)).toEqual([
      't-due-today',
      't-sched-today',
    ]);
    expect(todaySlice.completed.map((t) => t.id)).toEqual(['t-done']);

    // Upcoming excludes tasks already shown in Today active slice
    const upcoming = getPlannerUpcomingItems(
      allTasks,
      [],
      todayIso,
      new Set(todaySlice.active.map((t) => t.id)),
    );
    expect(upcoming.map((item) => item.task?.id)).toEqual([
      't-overdue',
      't-future',
    ]);
    expect(upcoming[0].bucket).toBe('overdue');
    expect(upcoming[1].bucket).toBe('future');

    // Weekly strip counts active tasks on 2026-12-05 (t-due-today, t-sched-today — excludes doneTask)
    expect(getActiveTaskCountForDate(allTasks, todayIso)).toBe(2);

    // Smart Planning insights detect overdue, approaching, high priority, and unscheduled
    const insights = generateSmartPlanningInsights({
      tasks: allTasks,
      todayIso,
    });
    expect(insights.map((i) => i.kind)).toContain('overdue');
    expect(insights.map((i) => i.kind)).toContain('approaching_deadline');
    expect(insights.map((i) => i.kind)).toContain('high_priority');
    expect(insights.map((i) => i.kind)).toContain('unscheduled');
  });

  it('builds Monday-first Calendar grid, navigates months, distinguishes scheduled vs deadline entries, and filters/sorts tasks', async () => {
    const testDb = createTestDatabase('calendar-filters');
    await bootstrapDatabase(testDb);

    const sem = await createSemester(
      { name: '1/2569', academicYear: 2569, term: '1', isCurrent: true },
      testDb,
    );
    const sub = await createSubject(
      { name: 'อัลกอริทึม', code: 'CS202', semesterId: sem.id, color: 'sky' },
      testDb,
    );
    const proj = await createProject(
      { title: 'โครงงานกราฟ', subjectId: sub.id },
      testDb,
    );
    const ms = await createMilestone(
      { projectId: proj.id, title: 'ส่งสเปก', dueDate: '2026-12-06' },
      testDb,
    );

    await createTask(
      {
        id: 'c-1',
        title: 'อ่านอัลกอริทึม',
        subjectId: sub.id,
        projectId: proj.id,
        category: 'reading',
        priority: 'high',
        scheduledDate: '2026-12-06',
        dueDate: '2026-12-10',
      },
      testDb,
    );
    await createTask(
      {
        id: 'c-2',
        title: 'ส่งสรุปรายงาน',
        subjectId: sub.id,
        category: 'report',
        priority: 'low',
        dueDate: '2026-12-06',
      },
      testDb,
    );

    const nextMonth = shiftMonth(2026, 12, 1);
    expect(nextMonth).toEqual({ year: 2027, month: 1 });

    // December 2026 starts on Tuesday (weekday 2) -> Monday-first grid begins 2026-11-30
    const grid = getMonthCalendarGrid(2026, 12, '2026-12-05');
    expect(grid[0].isoDate).toBe('2026-11-30');
    expect(grid.find((c) => c.isoDate === '2026-12-05')?.isToday).toBe(true);

    const allTasks = await getAllTasks(testDb);
    const dec6Entries = getCalendarDayEntries('2026-12-06', allTasks, [ms]);
    expect(dec6Entries.scheduledTasks.map((t) => t.id)).toEqual(['c-1']);
    expect(dec6Entries.deadlineTasks.map((t) => t.id)).toEqual(['c-2']);
    expect(dec6Entries.milestones.map((m) => m.id)).toEqual([ms.id]);

    // Combined filtering & sorting
    const baseFilters = createDefaultTaskFilterState();
    expect(
      filterAndSortTasks(
        allTasks,
        {
          ...baseFilters,
          subjectId: sub.id,
          projectId: proj.id,
          priority: 'high',
          searchQuery: 'อัลกอริทึม',
        },
        '2026-12-05',
      ).map((t) => t.id),
    ).toEqual(['c-1']);

    expect(
      filterAndSortTasks(
        allTasks,
        { ...baseFilters, sortBy: 'priority' },
        '2026-12-05',
      ).map((t) => t.id),
    ).toEqual(['c-1', 'c-2']);
  });
});
