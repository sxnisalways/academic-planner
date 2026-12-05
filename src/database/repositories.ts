import type {
  AppSettings,
  DatabaseStoreCounts,
  ISODateString,
  Milestone,
  PastelColorKey,
  Semester,
  Subject,
  Task,
  TaskStatus,
} from '@/types';
import { sortSubjectsList } from '@/utils';
import { APP_SETTINGS_ID, db, type AcademicPlannerDatabase } from './db';

export interface CreateSemesterInput {
  id?: string;
  name: string;
  academicYear: number;
  term: string;
  startDate?: ISODateString;
  endDate?: ISODateString;
  isCurrent?: boolean;
  isArchived?: boolean;
}

export interface UpdateSemesterInput {
  name?: string;
  academicYear?: number;
  term?: string;
  startDate?: ISODateString | null;
  endDate?: ISODateString | null;
  isCurrent?: boolean;
}

export interface CreateSubjectInput {
  id?: string;
  name: string;
  code?: string;
  semesterId: string;
  color: PastelColorKey;
  instructor?: string;
  notes?: string;
}

export interface UpdateSubjectInput {
  name?: string;
  code?: string | null;
  semesterId?: string;
  color?: PastelColorKey;
  instructor?: string | null;
  notes?: string | null;
}

function generateEntityId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeOptionalText(value?: string | null): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function validateSemesterDates(
  startDate?: ISODateString,
  endDate?: ISODateString,
): void {
  if (startDate && endDate && startDate > endDate) {
    throw new Error('วันเริ่มต้นภาคการศึกษาต้องไม่หลังวันสิ้นสุด');
  }
}

export async function getAppSettings(
  database: AcademicPlannerDatabase = db,
): Promise<AppSettings | undefined> {
  return database.settings.get(APP_SETTINGS_ID);
}

export async function getDatabaseStoreCounts(
  database: AcademicPlannerDatabase = db,
): Promise<DatabaseStoreCounts> {
  const [semesters, subjects, projects, milestones, tasks, subtasks, settings] =
    await Promise.all([
      database.semesters.count(),
      database.subjects.count(),
      database.projects.count(),
      database.milestones.count(),
      database.tasks.count(),
      database.subtasks.count(),
      database.settings.count(),
    ]);

  return {
    semesters,
    subjects,
    projects,
    milestones,
    tasks,
    subtasks,
    settings,
  };
}

export async function createSemester(
  input: CreateSemesterInput,
  database: AcademicPlannerDatabase = db,
): Promise<Semester> {
  const name = input.name.trim();
  const term = input.term.trim();
  if (!name) {
    throw new Error('กรุณาระบุชื่อภาคการศึกษา');
  }
  if (!term) {
    throw new Error('กรุณาระบุเทอม');
  }
  if (!Number.isInteger(input.academicYear) || input.academicYear <= 0) {
    throw new Error('กรุณาระบุปีการศึกษาเป็นตัวเลขจำนวนเต็ม');
  }

  const startDate = normalizeOptionalText(input.startDate);
  const endDate = normalizeOptionalText(input.endDate);
  validateSemesterDates(startDate, endDate);

  const isArchived = input.isArchived ?? false;
  const isCurrent = isArchived ? false : (input.isCurrent ?? false);
  const nowIso = new Date().toISOString();
  const id = input.id ?? generateEntityId('semester');

  const semester: Semester = {
    id,
    name,
    academicYear: input.academicYear,
    term,
    startDate,
    endDate,
    isCurrent,
    isArchived,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await database.transaction('rw', database.semesters, async () => {
    if (semester.isCurrent) {
      const existing = await database.semesters.toArray();
      for (const item of existing) {
        if (item.isCurrent) {
          await database.semesters.put({
            ...item,
            isCurrent: false,
            updatedAt: nowIso,
          });
        }
      }
    }

    await database.semesters.add(semester);
  });

  return semester;
}

export async function updateSemester(
  id: string,
  updates: UpdateSemesterInput,
  database: AcademicPlannerDatabase = db,
): Promise<Semester> {
  const nowIso = new Date().toISOString();

  return database.transaction('rw', database.semesters, async () => {
    const existing = await database.semesters.get(id);
    if (!existing) {
      throw new Error('ไม่พบข้อมูลภาคการศึกษาที่ต้องการแก้ไข');
    }

    const name =
      updates.name !== undefined ? updates.name.trim() : existing.name;
    const term =
      updates.term !== undefined ? updates.term.trim() : existing.term;
    const academicYear =
      updates.academicYear !== undefined
        ? updates.academicYear
        : existing.academicYear;

    if (!name) {
      throw new Error('กรุณาระบุชื่อภาคการศึกษา');
    }
    if (!term) {
      throw new Error('กรุณาระบุเทอม');
    }
    if (!Number.isInteger(academicYear) || academicYear <= 0) {
      throw new Error('กรุณาระบุปีการศึกษาเป็นตัวเลขจำนวนเต็ม');
    }

    const startDate =
      updates.startDate !== undefined
        ? normalizeOptionalText(updates.startDate)
        : existing.startDate;
    const endDate =
      updates.endDate !== undefined
        ? normalizeOptionalText(updates.endDate)
        : existing.endDate;
    validateSemesterDates(startDate, endDate);

    if (updates.isCurrent === true && existing.isArchived) {
      throw new Error('ไม่สามารถตั้งภาคการศึกษาที่เก็บเข้าคลังแล้วเป็นภาคเรียนปัจจุบันได้');
    }

    const nextIsCurrent =
      updates.isCurrent !== undefined ? updates.isCurrent : existing.isCurrent;

    if (nextIsCurrent) {
      const all = await database.semesters.toArray();
      for (const item of all) {
        if (item.id !== id && item.isCurrent) {
          await database.semesters.put({
            ...item,
            isCurrent: false,
            updatedAt: nowIso,
          });
        }
      }
    }

    const updated: Semester = {
      ...existing,
      name,
      academicYear,
      term,
      startDate,
      endDate,
      isCurrent: nextIsCurrent,
      updatedAt: nowIso,
    };

    await database.semesters.put(updated);
    return updated;
  });
}

export async function setCurrentSemester(
  id: string,
  database: AcademicPlannerDatabase = db,
): Promise<Semester> {
  const nowIso = new Date().toISOString();

  return database.transaction('rw', database.semesters, async () => {
    const target = await database.semesters.get(id);
    if (!target) {
      throw new Error('ไม่พบภาคการศึกษาที่เลือก');
    }
    if (target.isArchived) {
      throw new Error('ไม่สามารถตั้งภาคการศึกษาที่เก็บเข้าคลังแล้วเป็นภาคเรียนปัจจุบันได้');
    }

    const all = await database.semesters.toArray();
    for (const item of all) {
      if (item.id !== id && item.isCurrent) {
        await database.semesters.put({
          ...item,
          isCurrent: false,
          updatedAt: nowIso,
        });
      }
    }

    const updated: Semester = {
      ...target,
      isCurrent: true,
      updatedAt: nowIso,
    };

    await database.semesters.put(updated);
    return updated;
  });
}

export async function archiveSemester(
  id: string,
  database: AcademicPlannerDatabase = db,
): Promise<Semester> {
  const nowIso = new Date().toISOString();

  return database.transaction('rw', database.semesters, async () => {
    const target = await database.semesters.get(id);
    if (!target) {
      throw new Error('ไม่พบภาคการศึกษาที่ต้องการเก็บเข้าคลัง');
    }

    const updated: Semester = {
      ...target,
      isArchived: true,
      isCurrent: false,
      updatedAt: nowIso,
    };

    await database.semesters.put(updated);
    return updated;
  });
}

export async function restoreSemester(
  id: string,
  database: AcademicPlannerDatabase = db,
): Promise<Semester> {
  const nowIso = new Date().toISOString();

  return database.transaction('rw', database.semesters, async () => {
    const target = await database.semesters.get(id);
    if (!target) {
      throw new Error('ไม่พบภาคการศึกษาที่ต้องการกู้คืน');
    }

    const updated: Semester = {
      ...target,
      isArchived: false,
      updatedAt: nowIso,
    };

    await database.semesters.put(updated);
    return updated;
  });
}

export async function getSemesters(
  options: { includeArchived?: boolean } = {},
  database: AcademicPlannerDatabase = db,
): Promise<Semester[]> {
  const { includeArchived = false } = options;
  const all = await database.semesters.toArray();

  return all
    .filter((semester) => includeArchived || !semester.isArchived)
    .sort((a, b) => {
      if (a.academicYear !== b.academicYear) {
        return b.academicYear - a.academicYear;
      }
      const termDiff = b.term.localeCompare(a.term);
      if (termDiff !== 0) {
        return termDiff;
      }
      return a.name.localeCompare(b.name);
    });
}

export async function getSemesterById(
  id: string,
  database: AcademicPlannerDatabase = db,
): Promise<Semester | undefined> {
  return database.semesters.get(id);
}

export async function getCurrentSemester(
  database: AcademicPlannerDatabase = db,
): Promise<Semester | undefined> {
  const all = await database.semesters.toArray();
  return all.find((semester) => semester.isCurrent && !semester.isArchived);
}

export async function getAllSubjects(
  database: AcademicPlannerDatabase = db,
): Promise<Subject[]> {
  const subjects = await database.subjects.toArray();
  return sortSubjectsList(subjects);
}

export async function getSubjectById(
  id: string,
  database: AcademicPlannerDatabase = db,
): Promise<Subject | undefined> {
  return database.subjects.get(id);
}

export async function getSubjectsBySemesterId(
  semesterId: string,
  database: AcademicPlannerDatabase = db,
): Promise<Subject[]> {
  const subjects = await database.subjects
    .where('semesterId')
    .equals(semesterId)
    .toArray();

  return sortSubjectsList(subjects);
}

export async function createSubject(
  input: CreateSubjectInput,
  database: AcademicPlannerDatabase = db,
): Promise<Subject> {
  const name = input.name.trim();
  const semesterId = input.semesterId.trim();
  if (!name) {
    throw new Error('กรุณาระบุชื่อรายวิชา');
  }
  if (!semesterId) {
    throw new Error('กรุณาเลือกภาคการศึกษา');
  }

  const nowIso = new Date().toISOString();
  const id = input.id ?? generateEntityId('subject');

  return database.transaction(
    'rw',
    [database.subjects, database.semesters],
    async () => {
      const semester = await database.semesters.get(semesterId);
      if (!semester) {
        throw new Error('ไม่พบภาคการศึกษาที่เลือก กรุณาเลือกภาคการศึกษาที่ถูกต้อง');
      }

      const subject: Subject = {
        id,
        name,
        code: normalizeOptionalText(input.code),
        semesterId,
        color: input.color,
        instructor: normalizeOptionalText(input.instructor),
        notes: normalizeOptionalText(input.notes),
        isArchived: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      await database.subjects.add(subject);
      return subject;
    },
  );
}

export async function updateSubject(
  id: string,
  updates: UpdateSubjectInput,
  database: AcademicPlannerDatabase = db,
): Promise<Subject> {
  const nowIso = new Date().toISOString();

  return database.transaction(
    'rw',
    [database.subjects, database.semesters],
    async () => {
      const existing = await database.subjects.get(id);
      if (!existing) {
        throw new Error('ไม่พบรายวิชาที่ต้องการแก้ไข');
      }

      const name =
        updates.name !== undefined ? updates.name.trim() : existing.name;
      if (!name) {
        throw new Error('กรุณาระบุชื่อรายวิชา');
      }

      let semesterId = existing.semesterId;
      if (updates.semesterId !== undefined) {
        const nextSemesterId = updates.semesterId.trim();
        if (!nextSemesterId) {
          throw new Error('กรุณาเลือกภาคการศึกษา');
        }
        const semester = await database.semesters.get(nextSemesterId);
        if (!semester) {
          throw new Error('ไม่พบภาคการศึกษาที่เลือก กรุณาเลือกภาคการศึกษาที่ถูกต้อง');
        }
        semesterId = nextSemesterId;
      }

      const updated: Subject = {
        ...existing,
        name,
        code:
          updates.code !== undefined
            ? normalizeOptionalText(updates.code)
            : existing.code,
        semesterId,
        color: updates.color ?? existing.color,
        instructor:
          updates.instructor !== undefined
            ? normalizeOptionalText(updates.instructor)
            : existing.instructor,
        notes:
          updates.notes !== undefined
            ? normalizeOptionalText(updates.notes)
            : existing.notes,
        updatedAt: nowIso,
      };

      await database.subjects.put(updated);
      return updated;
    },
  );
}

export async function deleteSubject(
  id: string,
  database: AcademicPlannerDatabase = db,
): Promise<void> {
  await database.transaction('rw', database.subjects, async () => {
    await database.subjects.delete(id);
  });
}

function compareTasks(a: Task, b: Task): number {
  const dateA = a.dueDate ?? a.scheduledDate ?? '9999-12-31';
  const dateB = b.dueDate ?? b.scheduledDate ?? '9999-12-31';
  if (dateA !== dateB) {
    return dateA.localeCompare(dateB);
  }
  const timeA = a.dueTime ?? '99:99';
  const timeB = b.dueTime ?? '99:99';
  if (timeA !== timeB) {
    return timeA.localeCompare(timeB);
  }
  return a.orderIndex - b.orderIndex;
}

export async function getTasksByStatus(
  status: TaskStatus,
  database: AcademicPlannerDatabase = db,
): Promise<Task[]> {
  const tasks = await database.tasks.where('status').equals(status).toArray();
  return tasks.sort(compareTasks);
}

export async function getTasksForDate(
  isoDate: ISODateString,
  database: AcademicPlannerDatabase = db,
): Promise<Task[]> {
  const [dueTasks, scheduledTasks] = await Promise.all([
    database.tasks.where('dueDate').equals(isoDate).toArray(),
    database.tasks.where('scheduledDate').equals(isoDate).toArray(),
  ]);

  const byId = new Map<string, Task>();
  for (const task of dueTasks) {
    byId.set(task.id, task);
  }
  for (const task of scheduledTasks) {
    byId.set(task.id, task);
  }

  return Array.from(byId.values()).sort(compareTasks);
}

export async function getTasksInDateRange(
  startIso: ISODateString,
  endIso: ISODateString,
  database: AcademicPlannerDatabase = db,
): Promise<Task[]> {
  const tasks = await database.tasks
    .where('dueDate')
    .between(startIso, endIso, true, true)
    .toArray();

  return tasks.sort(compareTasks);
}

export async function getUpcomingDeadlines(
  afterIso: ISODateString,
  limit: number = 10,
  database: AcademicPlannerDatabase = db,
): Promise<{ tasks: Task[]; milestones: Milestone[] }> {
  const [candidateTasks, candidateMilestones] = await Promise.all([
    database.tasks.where('dueDate').aboveOrEqual(afterIso).toArray(),
    database.milestones.where('dueDate').aboveOrEqual(afterIso).toArray(),
  ]);

  const tasks = candidateTasks
    .filter((task) => task.status !== 'done')
    .sort(compareTasks)
    .slice(0, limit);

  const milestones = candidateMilestones
    .filter((milestone) => milestone.status !== 'completed')
    .sort((a, b) => {
      const dateA = a.dueDate ?? '9999-12-31';
      const dateB = b.dueDate ?? '9999-12-31';
      if (dateA !== dateB) {
        return dateA.localeCompare(dateB);
      }
      return a.orderIndex - b.orderIndex;
    })
    .slice(0, limit);

  return { tasks, milestones };
}
