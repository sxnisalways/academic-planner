import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AcademicPlannerDatabase,
  archiveSemester,
  bootstrapDatabase,
  createSemester,
  createSubject,
  deleteSubject,
  getAllSubjects,
  getCurrentSemester,
  getDatabaseStoreCounts,
  getSemesterById,
  getSemesters,
  getSubjectById,
  getSubjectsBySemesterId,
  restoreSemester,
  setCurrentSemester,
  updateSemester,
  updateSubject,
} from '@/database';
import {
  filterSubjects,
  formatSemesterDateRange,
  groupSubjectsBySemester,
} from '@/utils';

const createdDatabases: AcademicPlannerDatabase[] = [];

function createTestDatabase(suffix: string): AcademicPlannerDatabase {
  const dbName = `AcademicPlannerSubjectsTest_${suffix}_${Date.now()}_${Math.random()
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

describe('Semesters & Subjects CRUD, validation, filtering, and archive integrity', () => {
  it('creates and validates semesters and formats Thai Buddhist Era date ranges', async () => {
    const testDb = createTestDatabase('semester-create');
    await bootstrapDatabase(testDb);

    await expect(
      createSemester(
        {
          name: '   ',
          academicYear: 2569,
          term: '1',
        },
        testDb,
      ),
    ).rejects.toThrow();

    await expect(
      createSemester(
        {
          name: '1/2569',
          academicYear: 2569,
          term: '1',
          startDate: '2026-10-20',
          endDate: '2026-06-15',
        },
        testDb,
      ),
    ).rejects.toThrow();

    const created = await createSemester(
      {
        name: ' 1/2569 ',
        academicYear: 2569,
        term: ' 1 ',
        startDate: '2026-06-15',
        endDate: '2026-10-16',
        isCurrent: true,
      },
      testDb,
    );

    expect(created.name).toBe('1/2569');
    expect(created.term).toBe('1');
    expect(created.isCurrent).toBe(true);
    expect(created.isArchived).toBe(false);

    expect(
      formatSemesterDateRange(created.startDate, created.endDate, 'BE'),
    ).toBe('15 มิ.ย. – 16 ต.ค. 2569');

    const edited = await updateSemester(
      created.id,
      {
        name: 'ภาคต้น 2569',
        startDate: '2026-11-02',
        endDate: '2027-03-12',
      },
      testDb,
    );

    expect(edited.name).toBe('ภาคต้น 2569');
    expect(formatSemesterDateRange(edited.startDate, edited.endDate, 'BE')).toBe(
      '2 พ.ย. 2569 – 12 มี.ค. 2570',
    );
  });

  it('maintains strictly one current semester across create, update, and setCurrentSemester', async () => {
    const testDb = createTestDatabase('single-current');
    await bootstrapDatabase(testDb);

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
        isCurrent: false,
      },
      testDb,
    );
    const sem3 = await createSemester(
      {
        id: 'sem-3',
        name: '1/2570',
        academicYear: 2570,
        term: '1',
        isCurrent: true,
      },
      testDb,
    );

    expect(sem1.isCurrent).toBe(true);
    expect(sem2.isCurrent).toBe(false);
    expect(sem3.isCurrent).toBe(true);

    let current = await getCurrentSemester(testDb);
    expect(current?.id).toBe('sem-3');

    await setCurrentSemester('sem-2', testDb);
    current = await getCurrentSemester(testDb);
    expect(current?.id).toBe('sem-2');

    const allAfterSwitch = await getSemesters({ includeArchived: true }, testDb);
    expect(allAfterSwitch.filter((s) => s.isCurrent).map((s) => s.id)).toEqual([
      'sem-2',
    ]);

    await updateSemester('sem-1', { isCurrent: true }, testDb);
    const allAfterUpdate = await getSemesters({ includeArchived: true }, testDb);
    expect(allAfterUpdate.filter((s) => s.isCurrent).map((s) => s.id)).toEqual([
      'sem-1',
    ]);
  });

  it('archives and restores semesters while preserving all associated subjects', async () => {
    const testDb = createTestDatabase('archive-restore');
    await bootstrapDatabase(testDb);

    const sem = await createSemester(
      {
        id: 'sem-archive-test',
        name: '2/2568',
        academicYear: 2568,
        term: '2',
        isCurrent: true,
      },
      testDb,
    );

    const sub1 = await createSubject(
      {
        id: 'sub-preserved-1',
        name: 'ระบบปฏิบัติการ',
        code: 'CS311',
        semesterId: sem.id,
        color: 'sky',
      },
      testDb,
    );
    const sub2 = await createSubject(
      {
        id: 'sub-preserved-2',
        name: 'เครือข่ายคอมพิวเตอร์',
        semesterId: sem.id,
        color: 'lavender',
      },
      testDb,
    );

    const archived = await archiveSemester(sem.id, testDb);
    expect(archived.isArchived).toBe(true);
    expect(archived.isCurrent).toBe(false);

    expect(await getCurrentSemester(testDb)).toBeUndefined();
    expect(await getSemesters({ includeArchived: false }, testDb)).toHaveLength(
      0,
    );
    expect(await getSemesters({ includeArchived: true }, testDb)).toHaveLength(1);

    // Cannot mark an archived semester as current
    await expect(setCurrentSemester(sem.id, testDb)).rejects.toThrow();

    // Subjects must be 100% preserved while archived
    const subjectsWhileArchived = await getSubjectsBySemesterId(sem.id, testDb);
    expect(subjectsWhileArchived.map((s) => s.id).sort()).toEqual([
      sub1.id,
      sub2.id,
    ]);

    const restored = await restoreSemester(sem.id, testDb);
    expect(restored.isArchived).toBe(false);
    expect(restored.isCurrent).toBe(false);

    const fetchedSem = await getSemesterById(sem.id, testDb);
    expect(fetchedSem?.isArchived).toBe(false);
    const subjectsAfterRestore = await getSubjectsBySemesterId(sem.id, testDb);
    expect(subjectsAfterRestore.map((s) => s.id).sort()).toEqual([
      sub1.id,
      sub2.id,
    ]);
  });

  it('creates, edits, and deletes subjects while validating semester references and preserving unrelated records', async () => {
    const testDb = createTestDatabase('subject-crud');
    await bootstrapDatabase(testDb);
    const now = '2026-12-05T00:00:00.000Z';

    const sem1 = await createSemester(
      {
        id: 'sem-a',
        name: '1/2569',
        academicYear: 2569,
        term: '1',
        isCurrent: true,
      },
      testDb,
    );
    const sem2 = await createSemester(
      {
        id: 'sem-b',
        name: '2/2569',
        academicYear: 2569,
        term: '2',
      },
      testDb,
    );

    // Reject missing name or invalid semesterId
    await expect(
      createSubject(
        {
          name: '   ',
          semesterId: sem1.id,
          color: 'sage',
        },
        testDb,
      ),
    ).rejects.toThrow();

    await expect(
      createSubject(
        {
          name: 'วิศวกรรมซอฟต์แวร์',
          semesterId: 'non-existent-semester',
          color: 'sage',
        },
        testDb,
      ),
    ).rejects.toThrow();

    // Create without optional code
    const created = await createSubject(
      {
        name: '  วิศวกรรมซอฟต์แวร์  ',
        semesterId: sem1.id,
        color: 'peach',
        instructor: '  อ.สมศรี  ',
        notes: '  ห้อง 402  ',
      },
      testDb,
    );

    expect(created.name).toBe('วิศวกรรมซอฟต์แวร์');
    expect(created.code).toBeUndefined();
    expect(created.instructor).toBe('อ.สมศรี');
    expect(created.notes).toBe('ห้อง 402');

    // Keep another subject, project, and task to confirm deleteSubject is isolated
    const keepSubject = await createSubject(
      {
        id: 'sub-keep',
        name: 'ฐานข้อมูล',
        code: 'CS220',
        semesterId: sem1.id,
        color: 'sage',
      },
      testDb,
    );

    await testDb.projects.add({
      id: 'proj-unrelated',
      title: 'โครงงานฐานข้อมูล',
      subjectId: keepSubject.id,
      status: 'active',
      priority: 'medium',
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    });

    await testDb.tasks.add({
      id: 'task-unrelated',
      title: 'ออกแบบ ER Diagram',
      category: 'assignment',
      status: 'todo',
      priority: 'high',
      subjectId: keepSubject.id,
      orderIndex: 0,
      createdAt: now,
      updatedAt: now,
    });

    // Reject updating to non-existent semesterId
    await expect(
      updateSubject(created.id, { semesterId: 'invalid-sem' }, testDb),
    ).rejects.toThrow();

    const edited = await updateSubject(
      created.id,
      {
        name: 'วิศวกรรมซอฟต์แวร์ขั้นสูง',
        code: 'CS401',
        semesterId: sem2.id,
        color: 'butter',
        instructor: '',
      },
      testDb,
    );

    expect(edited.name).toBe('วิศวกรรมซอฟต์แวร์ขั้นสูง');
    expect(edited.code).toBe('CS401');
    expect(edited.semesterId).toBe(sem2.id);
    expect(edited.color).toBe('butter');
    expect(edited.instructor).toBeUndefined();

    // Delete created subject and verify unrelated entities remain intact
    await deleteSubject(created.id, testDb);
    expect(await getSubjectById(created.id, testDb)).toBeUndefined();
    expect(await getSubjectById(keepSubject.id, testDb)).toBeDefined();
    expect(await getSemesterById(sem1.id, testDb)).toBeDefined();
    expect(await getSemesterById(sem2.id, testDb)).toBeDefined();
    expect(await testDb.projects.get('proj-unrelated')).toBeDefined();
    expect(await testDb.tasks.get('task-unrelated')).toBeDefined();

    const counts = await getDatabaseStoreCounts(testDb);
    expect(counts).toEqual({
      semesters: 2,
      subjects: 1,
      projects: 1,
      milestones: 0,
      tasks: 1,
      subtasks: 0,
      settings: 1,
    });
  });

  it('searches subjects by name or code, filters by semester, and groups by semester cleanly', async () => {
    const testDb = createTestDatabase('search-filter-group');
    await bootstrapDatabase(testDb);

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

    await createSubject(
      {
        id: 's1',
        name: 'โครงสร้างข้อมูล',
        code: 'CS101',
        semesterId: sem1.id,
        color: 'sage',
      },
      testDb,
    );
    await createSubject(
      {
        id: 's2',
        name: 'ความน่าจะเป็นและสถิติ',
        code: 'ST204',
        semesterId: sem1.id,
        color: 'sky',
      },
      testDb,
    );
    await createSubject(
      {
        id: 's3',
        name: 'ปัญญาประดิษฐ์เบื้องต้น',
        code: 'CS305',
        semesterId: sem2.id,
        color: 'rose',
      },
      testDb,
    );

    const allSubjects = await getAllSubjects(testDb);
    const allSemesters = await getSemesters({ includeArchived: true }, testDb);

    // Search by code (case-insensitive)
    expect(
      filterSubjects(allSubjects, { searchQuery: 'cs' }).map((s) => s.id),
    ).toEqual(['s1', 's3']);

    // Search by Thai name
    expect(
      filterSubjects(allSubjects, { searchQuery: 'สถิติ' }).map((s) => s.id),
    ).toEqual(['s2']);

    // Filter by semester + search query together
    expect(
      filterSubjects(allSubjects, {
        semesterId: sem1.id,
        searchQuery: 'CS101',
      }).map((s) => s.id),
    ).toEqual(['s1']);

    // Grouping puts current semester first and attaches sorted subjects
    const grouped = groupSubjectsBySemester(allSubjects, allSemesters);
    expect(grouped.map((g) => g.semester?.id)).toEqual([sem1.id, sem2.id]);
    expect(grouped[0].subjects.map((s) => s.code)).toEqual(['CS101', 'ST204']);
    expect(grouped[1].subjects.map((s) => s.code)).toEqual(['CS305']);
  });
});
