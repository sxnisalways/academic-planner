import type {
  AppSettings,
  DatabaseStoreCounts,
  ISODateString,
  Milestone,
  Semester,
  Subject,
  Task,
  TaskStatus,
} from '@/types';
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
  const nowIso = new Date().toISOString();
  const id =
    input.id ??
    (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `semester-${Date.now()}`);

  const semester: Semester = {
    id,
    name: input.name,
    academicYear: input.academicYear,
    term: input.term,
    startDate: input.startDate,
    endDate: input.endDate,
    isCurrent: input.isCurrent ?? false,
    isArchived: input.isArchived ?? false,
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

export async function getSubjectsBySemesterId(
  semesterId: string,
  database: AcademicPlannerDatabase = db,
): Promise<Subject[]> {
  const subjects = await database.subjects
    .where('semesterId')
    .equals(semesterId)
    .toArray();

  return subjects.sort((a, b) => {
    const codeDiff = a.code.localeCompare(b.code);
    if (codeDiff !== 0) {
      return codeDiff;
    }
    return a.name.localeCompare(b.name);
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
