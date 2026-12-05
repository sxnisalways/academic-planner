import Dexie, { type EntityTable } from 'dexie';
import type {
  AppSettings,
  Milestone,
  Project,
  Semester,
  Subject,
  Subtask,
  Task,
} from '@/types';
import { getBangkokNowParts, toBuddhistYear } from '@/utils';

export const DATABASE_NAME = 'AcademicPlannerDB';
export const DATABASE_SCHEMA_VERSION = 3;
export const APP_SETTINGS_ID = 'app-settings' as const;

export function parseLegacySemesterLabel(
  rawLabel: string,
  fallbackAcademicYear: number,
): { name: string; academicYear: number; term: string } {
  const trimmed = rawLabel.trim();
  const termYearMatch = /(?:^|[^\d])([1-3]|S|s|summer|Summer)\s*\/\s*(\d{4})\b/.exec(
    trimmed,
  );
  if (termYearMatch) {
    return {
      name: trimmed,
      term: termYearMatch[1],
      academicYear: Number(termYearMatch[2]),
    };
  }

  const yearOnlyMatch = /\b(\d{4})\b/.exec(trimmed);
  if (yearOnlyMatch) {
    return {
      name: trimmed,
      term: trimmed,
      academicYear: Number(yearOnlyMatch[1]),
    };
  }

  return {
    name: trimmed,
    term: trimmed,
    academicYear: fallbackAcademicYear,
  };
}

export class AcademicPlannerDatabase extends Dexie {
  declare semesters: EntityTable<Semester, 'id'>;
  declare subjects: EntityTable<Subject, 'id'>;
  declare projects: EntityTable<Project, 'id'>;
  declare milestones: EntityTable<Milestone, 'id'>;
  declare tasks: EntityTable<Task, 'id'>;
  declare subtasks: EntityTable<Subtask, 'id'>;
  declare settings: EntityTable<AppSettings, 'id'>;

  constructor(name: string = DATABASE_NAME) {
    super(name);

    this.version(1).stores({
      subjects: 'id, code, name, semester, updatedAt',
      projects: 'id, subjectId, status, dueDate, updatedAt',
      milestones: 'id, projectId, status, dueDate, [projectId+orderIndex]',
      tasks:
        'id, subjectId, projectId, milestoneId, status, category, priority, dueDate, scheduledDate, [status+dueDate], updatedAt',
      subtasks: 'id, taskId, [taskId+orderIndex]',
      settings: 'id',
    });

    this.version(2)
      .stores({
        semesters:
          'id, academicYear, term, [academicYear+term], startDate, endDate, updatedAt',
        subjects: 'id, code, name, semesterId, semester, updatedAt',
        projects: 'id, subjectId, status, dueDate, updatedAt',
        milestones: 'id, projectId, status, dueDate, [projectId+orderIndex]',
        tasks:
          'id, subjectId, projectId, milestoneId, status, category, priority, dueDate, scheduledDate, [status+dueDate], updatedAt',
        subtasks: 'id, taskId, [taskId+orderIndex]',
        settings: 'id',
      })
      .upgrade(async (tx) => {
        const subjectsTable = tx.table<Subject, string>('subjects');
        const semestersTable = tx.table<Semester, string>('semesters');
        const settingsTable = tx.table<AppSettings, string>('settings');

        const nowIso = new Date().toISOString();
        const fallbackAcademicYear = toBuddhistYear(getBangkokNowParts().year);

        const existingSemesters = await semestersTable.toArray();
        const semesterByName = new Map<string, Semester>();
        for (const semester of existingSemesters) {
          semesterByName.set(semester.name.trim(), semester);
        }

        const existingSubjects = await subjectsTable.toArray();
        for (const subject of existingSubjects) {
          if (
            !subject.semesterId &&
            typeof subject.semester === 'string' &&
            subject.semester.trim().length > 0
          ) {
            const normalizedLabel = subject.semester.trim();
            let semester = semesterByName.get(normalizedLabel);

            if (!semester) {
              const parsed = parseLegacySemesterLabel(
                normalizedLabel,
                fallbackAcademicYear,
              );
              const id =
                typeof crypto !== 'undefined' &&
                typeof crypto.randomUUID === 'function'
                  ? crypto.randomUUID()
                  : `migrated-semester-${semesterByName.size + 1}`;

              semester = {
                id,
                name: parsed.name,
                academicYear: parsed.academicYear,
                term: parsed.term,
                isCurrent: false,
                isArchived: false,
                createdAt: nowIso,
                updatedAt: nowIso,
              };

              await semestersTable.put(semester);
              semesterByName.set(normalizedLabel, semester);
            }

            await subjectsTable.put({
              ...subject,
              semesterId: semester.id,
            });
          }
        }

        const existingSettings = await settingsTable.get(APP_SETTINGS_ID);
        if (existingSettings && existingSettings.schemaVersion < 2) {
          await settingsTable.put({
            ...existingSettings,
            schemaVersion: 2,
            updatedAt: nowIso,
          });
        }
      });

    this.version(DATABASE_SCHEMA_VERSION)
      .stores({
        semesters:
          'id, academicYear, term, [academicYear+term], startDate, endDate, updatedAt',
        subjects: 'id, code, name, semesterId, semester, updatedAt',
        projects: 'id, subjectId, semesterId, status, dueDate, updatedAt',
        milestones: 'id, projectId, status, dueDate, [projectId+orderIndex]',
        tasks:
          'id, subjectId, projectId, milestoneId, status, category, priority, dueDate, scheduledDate, [status+dueDate], updatedAt',
        subtasks: 'id, taskId, [taskId+orderIndex]',
        settings: 'id',
      })
      .upgrade(async (tx) => {
        const projectsTable = tx.table<Project, string>('projects');
        const subjectsTable = tx.table<Subject, string>('subjects');
        const settingsTable = tx.table<AppSettings, string>('settings');

        const nowIso = new Date().toISOString();
        const subjects = await subjectsTable.toArray();
        const subjectSemesterMap = new Map<string, string>();
        for (const subject of subjects) {
          if (subject.semesterId) {
            subjectSemesterMap.set(subject.id, subject.semesterId);
          }
        }

        const projects = await projectsTable.toArray();
        for (const project of projects) {
          if (!project.semesterId && project.subjectId) {
            const inferredSemesterId = subjectSemesterMap.get(project.subjectId);
            if (inferredSemesterId) {
              await projectsTable.put({
                ...project,
                semesterId: inferredSemesterId,
              });
            }
          }
        }

        const existingSettings = await settingsTable.get(APP_SETTINGS_ID);
        if (existingSettings) {
          await settingsTable.put({
            ...existingSettings,
            schemaVersion: DATABASE_SCHEMA_VERSION,
            themePreference: existingSettings.themePreference ?? 'warm-light',
            notificationsEnabled:
              existingSettings.notificationsEnabled ?? false,
            notificationLeadDays: existingSettings.notificationLeadDays ?? 1,
            updatedAt: nowIso,
          });
        }
      });
  }
}

export const db = new AcademicPlannerDatabase();
