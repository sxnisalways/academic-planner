import type {
  AppSettings,
  DatabaseStoreCounts,
  Milestone,
  Project,
  Semester,
  Subject,
  Subtask,
  Task,
} from '@/types';
import { getTodayInBangkok } from '@/utils';
import { createDefaultAppSettings } from './bootstrap';
import {
  APP_SETTINGS_ID,
  DATABASE_SCHEMA_VERSION,
  db,
  type AcademicPlannerDatabase,
} from './db';

export interface AcademicPlannerBackup {
  app: 'academic-planner';
  formatVersion: 1;
  schemaVersion: number;
  exportedAt: string;
  data: {
    semesters: Semester[];
    subjects: Subject[];
    projects: Project[];
    milestones: Milestone[];
    tasks: Task[];
    subtasks: Subtask[];
    settings: AppSettings[];
  };
}

export type BackupValidationResult =
  | {
      valid: true;
      backup: AcademicPlannerBackup;
      counts: DatabaseStoreCounts;
    }
  | {
      valid: false;
      errors: string[];
    };

const VALID_COLORS = new Set([
  'sage',
  'sky',
  'lavender',
  'peach',
  'butter',
  'rose',
  'stone',
]);
const VALID_TASK_CATEGORIES = new Set([
  'homework',
  'report',
  'exam',
  'lab',
  'class_activity',
  'project',
  'reading',
  'other',
  'assignment',
  'project_task',
]);
const VALID_TASK_STATUSES = new Set(['todo', 'in_progress', 'waiting', 'done']);
const VALID_PRIORITIES = new Set(['low', 'medium', 'high']);
const VALID_PROJECT_STATUSES = new Set([
  'planning',
  'active',
  'on_hold',
  'completed',
]);
const VALID_MILESTONE_STATUSES = new Set([
  'pending',
  'in_progress',
  'completed',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isOptionalISODate(value: unknown): boolean {
  if (value === undefined || value === null) {
    return true;
  }
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function validateBackupPayload(raw: unknown): BackupValidationResult {
  const errors: string[] = [];

  if (!isRecord(raw)) {
    return {
      valid: false,
      errors: ['ไฟล์สำรองข้อมูลต้องเป็น JSON Object'],
    };
  }

  if (raw.app !== 'academic-planner') {
    errors.push('ไฟล์นี้ไม่ใช่ไฟล์สำรองข้อมูลของ Academic Planner');
  }

  if (raw.formatVersion !== 1) {
    errors.push('เวอร์ชันรูปแบบไฟล์สำรองไม่รองรับ (รองรับ formatVersion = 1)');
  }

  if (typeof raw.schemaVersion !== 'number' || raw.schemaVersion < 1) {
    errors.push('ไม่พบ schemaVersion ที่ถูกต้องในไฟล์สำรอง');
  }

  if (!isRecord(raw.data)) {
    errors.push('ไม่พบโครงสร้างข้อมูลหลัก (data) ในไฟล์สำรอง');
    return { valid: false, errors };
  }

  const requiredTables = [
    'semesters',
    'subjects',
    'projects',
    'milestones',
    'tasks',
    'subtasks',
    'settings',
  ] as const;

  for (const key of requiredTables) {
    if (!Array.isArray(raw.data[key])) {
      errors.push(`ตาราง "${key}" ต้องเป็น Array`);
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const semesters = raw.data.semesters as unknown[];
  const subjects = raw.data.subjects as unknown[];
  const projects = raw.data.projects as unknown[];
  const milestones = raw.data.milestones as unknown[];
  const tasks = raw.data.tasks as unknown[];
  const subtasks = raw.data.subtasks as unknown[];
  const settings = raw.data.settings as unknown[];

  const collectIds = (
    rows: unknown[],
    tableName: string,
    validateRow: (row: Record<string, unknown>, index: number) => void,
  ): Set<string> => {
    const ids = new Set<string>();
    rows.forEach((row, index) => {
      if (!isRecord(row)) {
        errors.push(`${tableName}[${index}] มีรูปแบบข้อมูลไม่ถูกต้อง`);
        return;
      }
      if (!isNonEmptyString(row.id)) {
        errors.push(`${tableName}[${index}] ไม่มี id`);
        return;
      }
      if (ids.has(row.id)) {
        errors.push(`${tableName} มี id ซ้ำกัน: "${row.id}"`);
        return;
      }
      ids.add(row.id);
      validateRow(row, index);
    });
    return ids;
  };

  const semesterIds = collectIds(semesters, 'semesters', (row, index) => {
    if (!isNonEmptyString(row.name)) {
      errors.push(`semesters[${index}] ไม่มีชื่อภาคการศึกษา`);
    }
    if (typeof row.academicYear !== 'number') {
      errors.push(`semesters[${index}] ไม่มีปีการศึกษา (academicYear)`);
    }
    if (!isNonEmptyString(row.term)) {
      errors.push(`semesters[${index}] ไม่มีเทอม (term)`);
    }
    if (!isOptionalISODate(row.startDate) || !isOptionalISODate(row.endDate)) {
      errors.push(`semesters[${index}] มีรูปแบบวันที่ไม่ถูกต้อง`);
    }
  });

  const subjectIds = collectIds(subjects, 'subjects', (row, index) => {
    if (!isNonEmptyString(row.name)) {
      errors.push(`subjects[${index}] ไม่มีชื่อรายวิชา`);
    }
    if (typeof row.color !== 'string' || !VALID_COLORS.has(row.color)) {
      errors.push(`subjects[${index}] มีค่าสีไม่ถูกต้อง`);
    }
    if (
      row.semesterId !== undefined &&
      row.semesterId !== null &&
      (typeof row.semesterId !== 'string' || !semesterIds.has(row.semesterId))
    ) {
      errors.push(
        `subjects[${index}] อ้างอิง semesterId "${String(row.semesterId)}" ที่ไม่มีอยู่ในไฟล์สำรอง`,
      );
    }
  });

  const projectIds = collectIds(projects, 'projects', (row, index) => {
    if (!isNonEmptyString(row.title)) {
      errors.push(`projects[${index}] ไม่มีชื่อโปรเจกต์`);
    }
    if (
      typeof row.status !== 'string' ||
      !VALID_PROJECT_STATUSES.has(row.status)
    ) {
      errors.push(`projects[${index}] มีสถานะไม่ถูกต้อง`);
    }
    if (
      typeof row.priority !== 'string' ||
      !VALID_PRIORITIES.has(row.priority)
    ) {
      errors.push(`projects[${index}] มีความสำคัญไม่ถูกต้อง`);
    }
    if (!isOptionalISODate(row.startDate) || !isOptionalISODate(row.dueDate)) {
      errors.push(`projects[${index}] มีรูปแบบวันที่ไม่ถูกต้อง`);
    }
    if (
      row.subjectId !== undefined &&
      row.subjectId !== null &&
      (typeof row.subjectId !== 'string' || !subjectIds.has(row.subjectId))
    ) {
      errors.push(
        `projects[${index}] อ้างอิง subjectId "${String(row.subjectId)}" ที่ไม่มีอยู่ในไฟล์สำรอง`,
      );
    }
    if (
      row.semesterId !== undefined &&
      row.semesterId !== null &&
      (typeof row.semesterId !== 'string' || !semesterIds.has(row.semesterId))
    ) {
      errors.push(
        `projects[${index}] อ้างอิง semesterId "${String(row.semesterId)}" ที่ไม่มีอยู่ในไฟล์สำรอง`,
      );
    }
  });

  const milestoneIds = collectIds(milestones, 'milestones', (row, index) => {
    if (!isNonEmptyString(row.title)) {
      errors.push(`milestones[${index}] ไม่มีชื่อไมล์สโตน`);
    }
    if (
      typeof row.projectId !== 'string' ||
      !projectIds.has(row.projectId)
    ) {
      errors.push(
        `milestones[${index}] อ้างอิง projectId "${String(row.projectId)}" ที่ไม่มีอยู่ในไฟล์สำรอง`,
      );
    }
    if (
      typeof row.status !== 'string' ||
      !VALID_MILESTONE_STATUSES.has(row.status)
    ) {
      errors.push(`milestones[${index}] มีสถานะไม่ถูกต้อง`);
    }
    if (!isOptionalISODate(row.dueDate)) {
      errors.push(`milestones[${index}] มีรูปแบบวันที่ไม่ถูกต้อง`);
    }
  });

  const taskIds = collectIds(tasks, 'tasks', (row, index) => {
    if (!isNonEmptyString(row.title)) {
      errors.push(`tasks[${index}] ไม่มีชื่องาน`);
    }
    if (
      typeof row.category !== 'string' ||
      !VALID_TASK_CATEGORIES.has(row.category)
    ) {
      errors.push(`tasks[${index}] มีหมวดหมู่ไม่ถูกต้อง`);
    }
    if (
      typeof row.status !== 'string' ||
      !VALID_TASK_STATUSES.has(row.status)
    ) {
      errors.push(`tasks[${index}] มีสถานะไม่ถูกต้อง`);
    }
    if (
      typeof row.priority !== 'string' ||
      !VALID_PRIORITIES.has(row.priority)
    ) {
      errors.push(`tasks[${index}] มีความสำคัญไม่ถูกต้อง`);
    }
    if (!isOptionalISODate(row.dueDate) || !isOptionalISODate(row.scheduledDate)) {
      errors.push(`tasks[${index}] มีรูปแบบวันที่ไม่ถูกต้อง`);
    }
    if (
      row.subjectId !== undefined &&
      row.subjectId !== null &&
      (typeof row.subjectId !== 'string' || !subjectIds.has(row.subjectId))
    ) {
      errors.push(
        `tasks[${index}] อ้างอิง subjectId "${String(row.subjectId)}" ที่ไม่มีอยู่ในไฟล์สำรอง`,
      );
    }
    if (
      row.projectId !== undefined &&
      row.projectId !== null &&
      (typeof row.projectId !== 'string' || !projectIds.has(row.projectId))
    ) {
      errors.push(
        `tasks[${index}] อ้างอิง projectId "${String(row.projectId)}" ที่ไม่มีอยู่ในไฟล์สำรอง`,
      );
    }
    if (
      row.milestoneId !== undefined &&
      row.milestoneId !== null &&
      (typeof row.milestoneId !== 'string' || !milestoneIds.has(row.milestoneId))
    ) {
      errors.push(
        `tasks[${index}] อ้างอิง milestoneId "${String(row.milestoneId)}" ที่ไม่มีอยู่ในไฟล์สำรอง`,
      );
    }
  });

  collectIds(subtasks, 'subtasks', (row, index) => {
    if (!isNonEmptyString(row.title)) {
      errors.push(`subtasks[${index}] ไม่มีชื่องานย่อย`);
    }
    if (typeof row.taskId !== 'string' || !taskIds.has(row.taskId)) {
      errors.push(
        `subtasks[${index}] อ้างอิง taskId "${String(row.taskId)}" ที่ไม่มีอยู่ในไฟล์สำรอง`,
      );
    }
    if (typeof row.isCompleted !== 'boolean') {
      errors.push(`subtasks[${index}] ไม่มีค่า isCompleted ที่ถูกต้อง`);
    }
  });

  settings.forEach((row, index) => {
    if (!isRecord(row) || row.id !== APP_SETTINGS_ID) {
      errors.push(`settings[${index}] ต้องมี id เป็น "${APP_SETTINGS_ID}"`);
    }
  });

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const typedBackup = raw as unknown as AcademicPlannerBackup;
  return {
    valid: true,
    backup: typedBackup,
    counts: {
      semesters: typedBackup.data.semesters.length,
      subjects: typedBackup.data.subjects.length,
      projects: typedBackup.data.projects.length,
      milestones: typedBackup.data.milestones.length,
      tasks: typedBackup.data.tasks.length,
      subtasks: typedBackup.data.subtasks.length,
      settings: typedBackup.data.settings.length,
    },
  };
}

export async function exportDatabaseToBackup(
  database: AcademicPlannerDatabase = db,
): Promise<{ backup: AcademicPlannerBackup; filename: string }> {
  const nowIso = new Date().toISOString();
  const todayBangkok = getTodayInBangkok();

  const backup = await database.transaction(
    'rw',
    [
      database.semesters,
      database.subjects,
      database.projects,
      database.milestones,
      database.tasks,
      database.subtasks,
      database.settings,
    ],
    async () => {
      const existingSettings =
        (await database.settings.get(APP_SETTINGS_ID)) ??
        createDefaultAppSettings(nowIso);
      const updatedSettings: AppSettings = {
        ...existingSettings,
        lastBackupAt: nowIso,
        updatedAt: nowIso,
      };
      await database.settings.put(updatedSettings);

      const [
        semesters,
        subjects,
        projects,
        milestones,
        tasks,
        subtasks,
        settings,
      ] = await Promise.all([
        database.semesters.toArray(),
        database.subjects.toArray(),
        database.projects.toArray(),
        database.milestones.toArray(),
        database.tasks.toArray(),
        database.subtasks.toArray(),
        database.settings.toArray(),
      ]);

      return {
        app: 'academic-planner' as const,
        formatVersion: 1 as const,
        schemaVersion: DATABASE_SCHEMA_VERSION,
        exportedAt: nowIso,
        data: {
          semesters,
          subjects,
          projects,
          milestones,
          tasks,
          subtasks,
          settings,
        },
      };
    },
  );

  return {
    backup,
    filename: `academic-planner-backup-${todayBangkok}.json`,
  };
}

export async function importBackupIntoDatabase(
  raw: unknown,
  strategy: 'replace' | 'merge' = 'replace',
  database: AcademicPlannerDatabase = db,
): Promise<DatabaseStoreCounts> {
  const validation = validateBackupPayload(raw);
  if (!validation.valid) {
    throw new Error(validation.errors.join(' | '));
  }

  const { data } = validation.backup;
  const nowIso = new Date().toISOString();

  const normalizedSettings: AppSettings[] =
    data.settings.length > 0
      ? data.settings.map((item) => ({
          ...createDefaultAppSettings(item.createdAt ?? nowIso),
          ...item,
          id: APP_SETTINGS_ID,
          schemaVersion: DATABASE_SCHEMA_VERSION,
          updatedAt: nowIso,
        }))
      : [createDefaultAppSettings(nowIso)];

  return database.transaction(
    'rw',
    [
      database.semesters,
      database.subjects,
      database.projects,
      database.milestones,
      database.tasks,
      database.subtasks,
      database.settings,
    ],
    async () => {
      if (strategy === 'replace') {
        await Promise.all([
          database.subtasks.clear(),
          database.tasks.clear(),
          database.milestones.clear(),
          database.projects.clear(),
          database.subjects.clear(),
          database.semesters.clear(),
          database.settings.clear(),
        ]);

        if (data.semesters.length > 0) {
          await database.semesters.bulkAdd(data.semesters);
        }
        if (data.subjects.length > 0) {
          await database.subjects.bulkAdd(data.subjects);
        }
        if (data.projects.length > 0) {
          await database.projects.bulkAdd(data.projects);
        }
        if (data.milestones.length > 0) {
          await database.milestones.bulkAdd(data.milestones);
        }
        if (data.tasks.length > 0) {
          await database.tasks.bulkAdd(data.tasks);
        }
        if (data.subtasks.length > 0) {
          await database.subtasks.bulkAdd(data.subtasks);
        }
        await database.settings.bulkAdd(normalizedSettings);
      } else {
        if (data.semesters.length > 0) {
          await database.semesters.bulkPut(data.semesters);
        }
        if (data.subjects.length > 0) {
          await database.subjects.bulkPut(data.subjects);
        }
        if (data.projects.length > 0) {
          await database.projects.bulkPut(data.projects);
        }
        if (data.milestones.length > 0) {
          await database.milestones.bulkPut(data.milestones);
        }
        if (data.tasks.length > 0) {
          await database.tasks.bulkPut(data.tasks);
        }
        if (data.subtasks.length > 0) {
          await database.subtasks.bulkPut(data.subtasks);
        }
        await database.settings.bulkPut(normalizedSettings);
      }

      const [
        semestersCount,
        subjectsCount,
        projectsCount,
        milestonesCount,
        tasksCount,
        subtasksCount,
        settingsCount,
      ] = await Promise.all([
        database.semesters.count(),
        database.subjects.count(),
        database.projects.count(),
        database.milestones.count(),
        database.tasks.count(),
        database.subtasks.count(),
        database.settings.count(),
      ]);

      return {
        semesters: semestersCount,
        subjects: subjectsCount,
        projects: projectsCount,
        milestones: milestonesCount,
        tasks: tasksCount,
        subtasks: subtasksCount,
        settings: settingsCount,
      };
    },
  );
}
