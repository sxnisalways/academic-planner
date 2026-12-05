import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AcademicPlannerDatabase,
  archiveProject,
  bootstrapDatabase,
  createMilestone,
  createProject,
  createSemester,
  createSubject,
  createSubtask,
  createTask,
  deleteMilestone,
  deleteProject,
  exportDatabaseToBackup,
  getAllMilestones,
  getAllProjects,
  getAllTasks,
  getDatabaseStoreCounts,
  getMilestonesByProjectId,
  getProjectById,
  getSubtasksByTaskId,
  importBackupIntoDatabase,
  restoreProject,
  toggleMilestoneCompleted,
  toggleSubtaskCompleted,
  toggleTaskCompleted,
  validateBackupPayload,
} from '@/database';
import {
  calculateProjectProgress,
  calculateSubtaskProgress,
  computeAcademicStatistics,
} from '@/utils';

const createdDatabases: AcademicPlannerDatabase[] = [];

function createTestDatabase(suffix: string): AcademicPlannerDatabase {
  const dbName = `AcademicPlannerProjBackupTest_${suffix}_${Date.now()}_${Math.random()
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

describe('Projects, Milestones, Subtasks, Progress, Statistics & Backup/Restore', () => {
  it('manages projects, milestones, subtasks (3/5), real progress, and preserves tasks when deleting a project', async () => {
    const testDb = createTestDatabase('project-progress');
    await bootstrapDatabase(testDb);

    const sem = await createSemester(
      { name: '1/2569', academicYear: 2569, term: '1', isCurrent: true },
      testDb,
    );
    const sub = await createSubject(
      { name: 'วิศวกรรมซอฟต์แวร์', code: 'CS301', semesterId: sem.id, color: 'lavender' },
      testDb,
    );

    const project = await createProject(
      {
        title: 'ระบบจัดการหอพัก',
        subjectId: sub.id,
        startDate: '2026-12-01',
        dueDate: '2026-12-30',
        priority: 'high',
      },
      testDb,
    );
    expect(project.semesterId).toBe(sem.id);

    const ms1 = await createMilestone(
      { projectId: project.id, title: 'ออกแบบ UI', dueDate: '2026-12-10' },
      testDb,
    );
    const ms2 = await createMilestone(
      { projectId: project.id, title: 'ทดสอบระบบ', dueDate: '2026-12-25' },
      testDb,
    );

    const task1 = await createTask(
      {
        title: 'สร้างหน้า Login',
        subjectId: sub.id,
        projectId: project.id,
        milestoneId: ms1.id,
        category: 'project',
        dueDate: '2026-12-08',
      },
      testDb,
    );
    const task2 = await createTask(
      {
        title: 'เชื่อมต่อ API',
        subjectId: sub.id,
        projectId: project.id,
        milestoneId: ms2.id,
        category: 'project',
        dueDate: '2026-12-20',
      },
      testDb,
    );

    // 5 subtasks, complete 3 -> 3/5 (60%)
    const subs = await Promise.all(
      [1, 2, 3, 4, 5].map((n) =>
        createSubtask({ taskId: task1.id, title: `งานย่อย ${n}` }, testDb),
      ),
    );
    await toggleSubtaskCompleted(subs[0].id, testDb);
    await toggleSubtaskCompleted(subs[1].id, testDb);
    await toggleSubtaskCompleted(subs[2].id, testDb);

    const fetchedSubtasks = await getSubtasksByTaskId(task1.id, testDb);
    const subProgress = calculateSubtaskProgress(fetchedSubtasks);
    expect(subProgress).toEqual({ completed: 3, total: 5, percentage: 60 });

    // Complete 1 milestone and 1 task out of 4 total items -> 50%
    await toggleMilestoneCompleted(ms1.id, testDb);
    await toggleTaskCompleted(task1.id, testDb);

    const projMilestones = await getMilestonesByProjectId(project.id, testDb);
    const projTasks = (await getAllTasks(testDb)).filter(
      (t) => t.projectId === project.id,
    );
    expect(calculateProjectProgress(projTasks, projMilestones)).toEqual({
      completedTasks: 1,
      totalTasks: 2,
      completedMilestones: 1,
      totalMilestones: 2,
      completedItems: 2,
      totalItems: 4,
      percentage: 50,
    });

    // Archive and restore project without deleting tasks/milestones
    await archiveProject(project.id, testDb);
    expect(await getAllProjects({ includeArchived: false }, testDb)).toHaveLength(
      0,
    );
    await restoreProject(project.id, testDb);
    expect(await getAllProjects({ includeArchived: false }, testDb)).toHaveLength(
      1,
    );

    // Deleting a single milestone unlinks task2.milestoneId safely
    await deleteMilestone(ms2.id, testDb);
    const task2AfterMsDelete = (await getAllTasks(testDb)).find(
      (t) => t.id === task2.id,
    );
    expect(task2AfterMsDelete?.milestoneId).toBeUndefined();
    expect(task2AfterMsDelete?.projectId).toBe(project.id);

    // Deleting project removes project & remaining milestones, but PRESERVES tasks and subtasks!
    await deleteProject(project.id, testDb);
    expect(await getProjectById(project.id, testDb)).toBeUndefined();
    expect(await getAllMilestones(testDb)).toHaveLength(0);

    const remainingTasks = await getAllTasks(testDb);
    expect(remainingTasks).toHaveLength(2);
    expect(remainingTasks.every((t) => t.projectId === undefined)).toBe(true);
    expect(await getSubtasksByTaskId(task1.id, testDb)).toHaveLength(5);
  });

  it('computes accurate statistics, exports JSON backup, rejects invalid imports safely, and restores into a clean database (FLOW D)', async () => {
    const sourceDb = createTestDatabase('backup-source');
    const cleanTargetDb = createTestDatabase('backup-target');
    await bootstrapDatabase(sourceDb);
    await bootstrapDatabase(cleanTargetDb);

    const sem = await createSemester(
      { name: '1/2569', academicYear: 2569, term: '1', isCurrent: true },
      sourceDb,
    );
    const sub = await createSubject(
      { name: 'ฐานข้อมูล', code: 'CS220', semesterId: sem.id, color: 'peach' },
      sourceDb,
    );
    const proj = await createProject(
      { title: 'ออกแบบระบบคลังสินค้า', subjectId: sub.id },
      sourceDb,
    );
    const ms = await createMilestone(
      { projectId: proj.id, title: 'ส่ง ER Diagram', dueDate: '2026-12-10' },
      sourceDb,
    );
    const tDone = await createTask(
      {
        title: 'เขียน Schema',
        subjectId: sub.id,
        projectId: proj.id,
        milestoneId: ms.id,
        priority: 'high',
        status: 'done',
      },
      sourceDb,
    );
    await createTask(
      {
        title: 'ทำ Normalization',
        subjectId: sub.id,
        projectId: proj.id,
        priority: 'medium',
        dueDate: '2026-12-03', // overdue relative to 2026-12-05
      },
      sourceDb,
    );
    await createSubtask({ taskId: tDone.id, title: 'ตรวจ 3NF', isCompleted: true }, sourceDb);

    // Statistics check
    const stats = computeAcademicStatistics({
      tasks: await getAllTasks(sourceDb),
      subjects: [sub],
      projects: [proj],
      milestones: [ms],
      todayIso: '2026-12-05',
    });
    expect(stats.totalTasks).toBe(2);
    expect(stats.completedTasks).toBe(1);
    expect(stats.incompleteTasks).toBe(1);
    expect(stats.overdueTasks).toBe(1);
    expect(stats.completionRate).toBe(50);

    // Export backup
    const { backup, filename } = await exportDatabaseToBackup(sourceDb);
    expect(filename).toMatch(/^academic-planner-backup-\d{4}-\d{2}-\d{2}\.json$/);
    expect(backup.app).toBe('academic-planner');
    expect(backup.schemaVersion).toBe(3);

    const validation = validateBackupPayload(backup);
    expect(validation.valid).toBe(true);

    // Invalid backup (dangling subjectId reference) must be rejected without altering cleanTargetDb
    await createSemester(
      { id: 'keep-me', name: 'existing', academicYear: 2569, term: '1' },
      cleanTargetDb,
    );
    const corruptedBackup = structuredClone(backup);
    corruptedBackup.data.tasks[0].subjectId = 'non-existent-subject-id';

    const invalidCheck = validateBackupPayload(corruptedBackup);
    expect(invalidCheck.valid).toBe(false);
    await expect(
      importBackupIntoDatabase(corruptedBackup, 'replace', cleanTargetDb),
    ).rejects.toThrow();

    // Existing record in cleanTargetDb must still be intact!
    expect((await getDatabaseStoreCounts(cleanTargetDb)).semesters).toBe(1);

    // Valid restore into cleanTargetDb (FLOW D)
    const restoredCounts = await importBackupIntoDatabase(
      backup,
      'replace',
      cleanTargetDb,
    );
    expect(restoredCounts).toEqual({
      semesters: 1,
      subjects: 1,
      projects: 1,
      milestones: 1,
      tasks: 2,
      subtasks: 1,
      settings: 1,
    });

    const restoredTask = (await getAllTasks(cleanTargetDb)).find(
      (t) => t.id === tDone.id,
    );
    expect(restoredTask?.milestoneId).toBe(ms.id);
    expect(await getSubtasksByTaskId(tDone.id, cleanTargetDb)).toHaveLength(1);
  });

  it('validates, exports, and restores lab, class_activity, exam, and legacy task categories without deadlines', async () => {
    const sourceDb = createTestDatabase('categories-source');
    const targetDb = createTestDatabase('categories-target');
    await bootstrapDatabase(sourceDb);
    await bootstrapDatabase(targetDb);

    await createTask(
      {
        title: 'สอบย่อยเคมี',
        category: 'exam',
        scheduledDate: '2026-12-11',
      },
      sourceDb,
    );
    await createTask(
      {
        title: 'แล็บไทเทรต',
        category: 'lab',
        scheduledDate: '2026-12-12',
      },
      sourceDb,
    );
    await createTask(
      {
        title: 'เสวนาทางวิชาการ',
        category: 'class_activity',
        scheduledDate: '2026-12-13',
      },
      sourceDb,
    );
    await createTask(
      {
        title: 'งานเดิม (legacy assignment)',
        category: 'assignment',
        dueDate: '2026-12-15',
      },
      sourceDb,
    );

    const { backup } = await exportDatabaseToBackup(sourceDb);
    expect(validateBackupPayload(backup).valid).toBe(true);

    await importBackupIntoDatabase(backup, 'replace', targetDb);
    const restoredTasks = await getAllTasks(targetDb);
    expect(restoredTasks.map((t) => t.category).sort()).toEqual([
      'assignment',
      'class_activity',
      'exam',
      'lab',
    ]);
    expect(restoredTasks.find((t) => t.category === 'lab')?.dueDate).toBeUndefined();
    expect(
      restoredTasks.find((t) => t.category === 'class_activity')?.scheduledDate,
    ).toBe('2026-12-13');
  });
});
