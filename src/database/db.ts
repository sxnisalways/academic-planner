import Dexie, { type EntityTable } from 'dexie';
import type {
  AppSettings,
  Milestone,
  Project,
  Subject,
  Subtask,
  Task,
} from '@/types';

export const DATABASE_NAME = 'AcademicPlannerDB';
export const DATABASE_SCHEMA_VERSION = 1;
export const APP_SETTINGS_ID = 'app-settings' as const;

export class AcademicPlannerDatabase extends Dexie {
  declare subjects: EntityTable<Subject, 'id'>;
  declare projects: EntityTable<Project, 'id'>;
  declare milestones: EntityTable<Milestone, 'id'>;
  declare tasks: EntityTable<Task, 'id'>;
  declare subtasks: EntityTable<Subtask, 'id'>;
  declare settings: EntityTable<AppSettings, 'id'>;

  constructor(name: string = DATABASE_NAME) {
    super(name);

    this.version(DATABASE_SCHEMA_VERSION).stores({
      subjects: 'id, code, name, semester, updatedAt',
      projects: 'id, subjectId, status, dueDate, updatedAt',
      milestones: 'id, projectId, status, dueDate, [projectId+orderIndex]',
      tasks:
        'id, subjectId, projectId, milestoneId, status, category, priority, dueDate, scheduledDate, [status+dueDate], updatedAt',
      subtasks: 'id, taskId, [taskId+orderIndex]',
      settings: 'id',
    });
  }
}

export const db = new AcademicPlannerDatabase();
