import type {
  AppSettings,
  DatabaseStoreCounts,
  ISODateString,
  Milestone,
  Task,
} from '@/types';
import { APP_SETTINGS_ID, db, type AcademicPlannerDatabase } from './db';

export async function getAppSettings(
  database: AcademicPlannerDatabase = db,
): Promise<AppSettings | undefined> {
  return database.settings.get(APP_SETTINGS_ID);
}

export async function getDatabaseStoreCounts(
  database: AcademicPlannerDatabase = db,
): Promise<DatabaseStoreCounts> {
  const [subjects, projects, milestones, tasks, subtasks, settings] =
    await Promise.all([
      database.subjects.count(),
      database.projects.count(),
      database.milestones.count(),
      database.tasks.count(),
      database.subtasks.count(),
      database.settings.count(),
    ]);

  return {
    subjects,
    projects,
    milestones,
    tasks,
    subtasks,
    settings,
  };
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
