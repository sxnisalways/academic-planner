import {
  APP_SETTINGS_ID,
  db,
  type AcademicPlannerDatabase,
} from '@/database';
import {
  MIGRATION_TABLE_LABELS_TH,
  MIGRATION_TABLES,
  type LocalDatasetSnapshot,
  type LocalValidationResult,
  type MigrationTableName,
  type TableCounts,
  type ValidationIssue,
} from './types';
import {
  createEmptyTableCounts,
  isPlainObject,
  isValidFirestoreDocId,
  sumTableCounts,
} from './serialization';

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

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isOptionalISODate(value: unknown): boolean {
  if (value === undefined || value === null) {
    return true;
  }
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function collectValidIds(
  rows: unknown[],
  table: MigrationTableName,
  issues: ValidationIssue[],
  validateRow: (row: Record<string, unknown>, id: string) => void,
): Set<string> {
  const validRows: Array<{ row: Record<string, unknown>; id: string }> = [];
  const ids = new Set<string>();
  const label = MIGRATION_TABLE_LABELS_TH[table];

  for (const row of rows) {
    if (!isPlainObject(row)) {
      issues.push({
        table,
        code: 'INVALID_RECORD',
        messageTh: `พบข้อมูลในตาราง${label} (${table}) ที่ไม่ใช่รูปแบบ Object`,
      });
      continue;
    }

    if (!isNonEmptyString(row.id)) {
      issues.push({
        table,
        field: 'id',
        code: 'MISSING_ID',
        messageTh: `พบรายการในตาราง${label} (${table}) ที่ไม่มีรหัส (id)`,
      });
      continue;
    }

    if (!isValidFirestoreDocId(row.id)) {
      issues.push({
        table,
        recordId: row.id,
        field: 'id',
        code: 'INVALID_DOCUMENT_ID',
        messageTh: `รหัส "${row.id}" ในตาราง${label} (${table}) ไม่รองรับรูปแบบ Document ID ของ Firestore`,
      });
      continue;
    }

    if (ids.has(row.id)) {
      issues.push({
        table,
        recordId: row.id,
        field: 'id',
        code: 'DUPLICATE_ID',
        messageTh: `พบ id ซ้ำกันในตาราง${label} (${table}): "${row.id}"`,
      });
      continue;
    }

    ids.add(row.id);
    validRows.push({ row, id: row.id });
  }

  for (const item of validRows) {
    validateRow(item.row, item.id);
  }

  return ids;
}

export async function readLocalDataset(
  database: AcademicPlannerDatabase = db,
): Promise<LocalDatasetSnapshot> {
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
    semesters,
    subjects,
    projects,
    milestones,
    tasks,
    subtasks,
    settings,
  };
}

export function validateLocalDataset(
  dataset: LocalDatasetSnapshot,
): LocalValidationResult {
  const counts: TableCounts = createEmptyTableCounts();
  for (const table of MIGRATION_TABLES) {
    counts[table] = Array.isArray(dataset[table]) ? dataset[table].length : 0;
  }

  const issues: ValidationIssue[] = [];

  const semesterIds = collectValidIds(
    dataset.semesters as unknown[],
    'semesters',
    issues,
    (row, id) => {
      if (!isNonEmptyString(row.name)) {
        issues.push({
          table: 'semesters',
          recordId: id,
          field: 'name',
          code: 'INVALID_STRUCTURE',
          messageTh: `ภาคการศึกษา "${id}" ไม่มีชื่อภาคเรียน`,
        });
      }
      if (!isFiniteNumber(row.academicYear)) {
        issues.push({
          table: 'semesters',
          recordId: id,
          field: 'academicYear',
          code: 'INVALID_STRUCTURE',
          messageTh: `ภาคการศึกษา "${id}" ไม่มีปีการศึกษาที่ถูกต้อง`,
        });
      }
      if (!isNonEmptyString(row.term)) {
        issues.push({
          table: 'semesters',
          recordId: id,
          field: 'term',
          code: 'INVALID_STRUCTURE',
          messageTh: `ภาคการศึกษา "${id}" ไม่มีข้อมูลเทอม (term)`,
        });
      }
      if (typeof row.isCurrent !== 'boolean' || typeof row.isArchived !== 'boolean') {
        issues.push({
          table: 'semesters',
          recordId: id,
          field: 'isCurrent',
          code: 'INVALID_STRUCTURE',
          messageTh: `ภาคการศึกษา "${id}" มีสถานะ isCurrent หรือ isArchived ไม่ถูกต้อง`,
        });
      }
      if (!isOptionalISODate(row.startDate) || !isOptionalISODate(row.endDate)) {
        issues.push({
          table: 'semesters',
          recordId: id,
          field: 'startDate',
          code: 'INVALID_STRUCTURE',
          messageTh: `ภาคการศึกษา "${id}" มีรูปแบบวันที่เริ่มต้น/สิ้นสุดไม่ถูกต้อง`,
        });
      }
      if (!isNonEmptyString(row.createdAt) || !isNonEmptyString(row.updatedAt)) {
        issues.push({
          table: 'semesters',
          recordId: id,
          field: 'createdAt',
          code: 'INVALID_STRUCTURE',
          messageTh: `ภาคการศึกษา "${id}" ไม่มีข้อมูลเวลาสร้าง/อัปเดต`,
        });
      }
    },
  );

  const subjectIds = collectValidIds(
    dataset.subjects as unknown[],
    'subjects',
    issues,
    (row, id) => {
      if (!isNonEmptyString(row.name)) {
        issues.push({
          table: 'subjects',
          recordId: id,
          field: 'name',
          code: 'INVALID_STRUCTURE',
          messageTh: `รายวิชา "${id}" ไม่มีชื่อรายวิชา`,
        });
      }
      if (typeof row.color !== 'string' || !VALID_COLORS.has(row.color)) {
        issues.push({
          table: 'subjects',
          recordId: id,
          field: 'color',
          code: 'INVALID_STRUCTURE',
          messageTh: `รายวิชา "${id}" มีค่าสีไม่ถูกต้อง`,
        });
      }
      if (typeof row.isArchived !== 'boolean') {
        issues.push({
          table: 'subjects',
          recordId: id,
          field: 'isArchived',
          code: 'INVALID_STRUCTURE',
          messageTh: `รายวิชา "${id}" มีสถานะ isArchived ไม่ถูกต้อง`,
        });
      }
      if (
        row.semesterId !== undefined &&
        row.semesterId !== null &&
        (typeof row.semesterId !== 'string' || !semesterIds.has(row.semesterId))
      ) {
        issues.push({
          table: 'subjects',
          recordId: id,
          field: 'semesterId',
          code: 'INVALID_REFERENCE',
          messageTh: `รายวิชา "${id}" อ้างอิง semesterId "${String(row.semesterId)}" ที่ไม่มีอยู่ในตาราง semesters`,
        });
      }
      if (!isNonEmptyString(row.createdAt) || !isNonEmptyString(row.updatedAt)) {
        issues.push({
          table: 'subjects',
          recordId: id,
          field: 'createdAt',
          code: 'INVALID_STRUCTURE',
          messageTh: `รายวิชา "${id}" ไม่มีข้อมูลเวลาสร้าง/อัปเดต`,
        });
      }
    },
  );

  const projectIds = collectValidIds(
    dataset.projects as unknown[],
    'projects',
    issues,
    (row, id) => {
      if (!isNonEmptyString(row.title)) {
        issues.push({
          table: 'projects',
          recordId: id,
          field: 'title',
          code: 'INVALID_STRUCTURE',
          messageTh: `โปรเจกต์ "${id}" ไม่มีชื่อโปรเจกต์`,
        });
      }
      if (
        typeof row.status !== 'string' ||
        !VALID_PROJECT_STATUSES.has(row.status)
      ) {
        issues.push({
          table: 'projects',
          recordId: id,
          field: 'status',
          code: 'INVALID_STRUCTURE',
          messageTh: `โปรเจกต์ "${id}" มีสถานะไม่ถูกต้อง`,
        });
      }
      if (
        typeof row.priority !== 'string' ||
        !VALID_PRIORITIES.has(row.priority)
      ) {
        issues.push({
          table: 'projects',
          recordId: id,
          field: 'priority',
          code: 'INVALID_STRUCTURE',
          messageTh: `โปรเจกต์ "${id}" มีระดับความสำคัญไม่ถูกต้อง`,
        });
      }
      if (typeof row.isArchived !== 'boolean') {
        issues.push({
          table: 'projects',
          recordId: id,
          field: 'isArchived',
          code: 'INVALID_STRUCTURE',
          messageTh: `โปรเจกต์ "${id}" มีสถานะ isArchived ไม่ถูกต้อง`,
        });
      }
      if (!isOptionalISODate(row.startDate) || !isOptionalISODate(row.dueDate)) {
        issues.push({
          table: 'projects',
          recordId: id,
          field: 'dueDate',
          code: 'INVALID_STRUCTURE',
          messageTh: `โปรเจกต์ "${id}" มีรูปแบบวันที่ไม่ถูกต้อง`,
        });
      }
      if (
        row.subjectId !== undefined &&
        row.subjectId !== null &&
        (typeof row.subjectId !== 'string' || !subjectIds.has(row.subjectId))
      ) {
        issues.push({
          table: 'projects',
          recordId: id,
          field: 'subjectId',
          code: 'INVALID_REFERENCE',
          messageTh: `โปรเจกต์ "${id}" อ้างอิง subjectId "${String(row.subjectId)}" ที่ไม่มีอยู่ในตาราง subjects`,
        });
      }
      if (
        row.semesterId !== undefined &&
        row.semesterId !== null &&
        (typeof row.semesterId !== 'string' || !semesterIds.has(row.semesterId))
      ) {
        issues.push({
          table: 'projects',
          recordId: id,
          field: 'semesterId',
          code: 'INVALID_REFERENCE',
          messageTh: `โปรเจกต์ "${id}" อ้างอิง semesterId "${String(row.semesterId)}" ที่ไม่มีอยู่ในตาราง semesters`,
        });
      }
      if (!isNonEmptyString(row.createdAt) || !isNonEmptyString(row.updatedAt)) {
        issues.push({
          table: 'projects',
          recordId: id,
          field: 'createdAt',
          code: 'INVALID_STRUCTURE',
          messageTh: `โปรเจกต์ "${id}" ไม่มีข้อมูลเวลาสร้าง/อัปเดต`,
        });
      }
    },
  );

  const milestoneIds = collectValidIds(
    dataset.milestones as unknown[],
    'milestones',
    issues,
    (row, id) => {
      if (!isNonEmptyString(row.title)) {
        issues.push({
          table: 'milestones',
          recordId: id,
          field: 'title',
          code: 'INVALID_STRUCTURE',
          messageTh: `ไมล์สโตน "${id}" ไม่มีชื่อไมล์สโตน`,
        });
      }
      if (
        !isNonEmptyString(row.projectId) ||
        !projectIds.has(row.projectId)
      ) {
        issues.push({
          table: 'milestones',
          recordId: id,
          field: 'projectId',
          code: 'INVALID_REFERENCE',
          messageTh: `ไมล์สโตน "${id}" อ้างอิง projectId "${String(row.projectId ?? '')}" ที่ไม่มีอยู่ในตาราง projects`,
        });
      }
      if (
        typeof row.status !== 'string' ||
        !VALID_MILESTONE_STATUSES.has(row.status)
      ) {
        issues.push({
          table: 'milestones',
          recordId: id,
          field: 'status',
          code: 'INVALID_STRUCTURE',
          messageTh: `ไมล์สโตน "${id}" มีสถานะไม่ถูกต้อง`,
        });
      }
      if (!isFiniteNumber(row.orderIndex)) {
        issues.push({
          table: 'milestones',
          recordId: id,
          field: 'orderIndex',
          code: 'INVALID_STRUCTURE',
          messageTh: `ไมล์สโตน "${id}" ไม่มีลำดับ orderIndex ที่ถูกต้อง`,
        });
      }
      if (!isOptionalISODate(row.dueDate)) {
        issues.push({
          table: 'milestones',
          recordId: id,
          field: 'dueDate',
          code: 'INVALID_STRUCTURE',
          messageTh: `ไมล์สโตน "${id}" มีรูปแบบวันที่กำหนดส่งไม่ถูกต้อง`,
        });
      }
      if (!isNonEmptyString(row.createdAt) || !isNonEmptyString(row.updatedAt)) {
        issues.push({
          table: 'milestones',
          recordId: id,
          field: 'createdAt',
          code: 'INVALID_STRUCTURE',
          messageTh: `ไมล์สโตน "${id}" ไม่มีข้อมูลเวลาสร้าง/อัปเดต`,
        });
      }
    },
  );

  const taskIds = collectValidIds(
    dataset.tasks as unknown[],
    'tasks',
    issues,
    (row, id) => {
      if (!isNonEmptyString(row.title)) {
        issues.push({
          table: 'tasks',
          recordId: id,
          field: 'title',
          code: 'INVALID_STRUCTURE',
          messageTh: `งาน "${id}" ไม่มีชื่องาน`,
        });
      }
      if (
        typeof row.category !== 'string' ||
        !VALID_TASK_CATEGORIES.has(row.category)
      ) {
        issues.push({
          table: 'tasks',
          recordId: id,
          field: 'category',
          code: 'INVALID_STRUCTURE',
          messageTh: `งาน "${id}" มีหมวดหมู่ไม่ถูกต้อง`,
        });
      }
      if (
        typeof row.status !== 'string' ||
        !VALID_TASK_STATUSES.has(row.status)
      ) {
        issues.push({
          table: 'tasks',
          recordId: id,
          field: 'status',
          code: 'INVALID_STRUCTURE',
          messageTh: `งาน "${id}" มีสถานะไม่ถูกต้อง`,
        });
      }
      if (
        typeof row.priority !== 'string' ||
        !VALID_PRIORITIES.has(row.priority)
      ) {
        issues.push({
          table: 'tasks',
          recordId: id,
          field: 'priority',
          code: 'INVALID_STRUCTURE',
          messageTh: `งาน "${id}" มีระดับความสำคัญไม่ถูกต้อง`,
        });
      }
      if (!isFiniteNumber(row.orderIndex)) {
        issues.push({
          table: 'tasks',
          recordId: id,
          field: 'orderIndex',
          code: 'INVALID_STRUCTURE',
          messageTh: `งาน "${id}" ไม่มีลำดับ orderIndex ที่ถูกต้อง`,
        });
      }
      if (!isOptionalISODate(row.dueDate) || !isOptionalISODate(row.scheduledDate)) {
        issues.push({
          table: 'tasks',
          recordId: id,
          field: 'dueDate',
          code: 'INVALID_STRUCTURE',
          messageTh: `งาน "${id}" มีรูปแบบวันที่ไม่ถูกต้อง`,
        });
      }
      if (
        row.subjectId !== undefined &&
        row.subjectId !== null &&
        (typeof row.subjectId !== 'string' || !subjectIds.has(row.subjectId))
      ) {
        issues.push({
          table: 'tasks',
          recordId: id,
          field: 'subjectId',
          code: 'INVALID_REFERENCE',
          messageTh: `งาน "${id}" อ้างอิง subjectId "${String(row.subjectId)}" ที่ไม่มีอยู่ในตาราง subjects`,
        });
      }
      if (
        row.projectId !== undefined &&
        row.projectId !== null &&
        (typeof row.projectId !== 'string' || !projectIds.has(row.projectId))
      ) {
        issues.push({
          table: 'tasks',
          recordId: id,
          field: 'projectId',
          code: 'INVALID_REFERENCE',
          messageTh: `งาน "${id}" อ้างอิง projectId "${String(row.projectId)}" ที่ไม่มีอยู่ในตาราง projects`,
        });
      }
      if (
        row.milestoneId !== undefined &&
        row.milestoneId !== null &&
        (typeof row.milestoneId !== 'string' || !milestoneIds.has(row.milestoneId))
      ) {
        issues.push({
          table: 'tasks',
          recordId: id,
          field: 'milestoneId',
          code: 'INVALID_REFERENCE',
          messageTh: `งาน "${id}" อ้างอิง milestoneId "${String(row.milestoneId)}" ที่ไม่มีอยู่ในตาราง milestones`,
        });
      }
      if (row.links !== undefined && row.links !== null) {
        if (
          !Array.isArray(row.links) ||
          row.links.some((link) => !isPlainObject(link) || !isNonEmptyString(link.url))
        ) {
          issues.push({
            table: 'tasks',
            recordId: id,
            field: 'links',
            code: 'INVALID_STRUCTURE',
            messageTh: `งาน "${id}" มีรูปแบบรายการลิงก์แนบไม่ถูกต้อง`,
          });
        }
      }
      if (!isNonEmptyString(row.createdAt) || !isNonEmptyString(row.updatedAt)) {
        issues.push({
          table: 'tasks',
          recordId: id,
          field: 'createdAt',
          code: 'INVALID_STRUCTURE',
          messageTh: `งาน "${id}" ไม่มีข้อมูลเวลาสร้าง/อัปเดต`,
        });
      }
    },
  );

  collectValidIds(
    dataset.subtasks as unknown[],
    'subtasks',
    issues,
    (row, id) => {
      if (!isNonEmptyString(row.title)) {
        issues.push({
          table: 'subtasks',
          recordId: id,
          field: 'title',
          code: 'INVALID_STRUCTURE',
          messageTh: `งานย่อย "${id}" ไม่มีชื่องานย่อย`,
        });
      }
      if (!isNonEmptyString(row.taskId) || !taskIds.has(row.taskId)) {
        issues.push({
          table: 'subtasks',
          recordId: id,
          field: 'taskId',
          code: 'INVALID_REFERENCE',
          messageTh: `งานย่อย "${id}" อ้างอิง taskId "${String(row.taskId ?? '')}" ที่ไม่มีอยู่ในตาราง tasks`,
        });
      }
      if (typeof row.isCompleted !== 'boolean') {
        issues.push({
          table: 'subtasks',
          recordId: id,
          field: 'isCompleted',
          code: 'INVALID_STRUCTURE',
          messageTh: `งานย่อย "${id}" ไม่มีสถานะ isCompleted ที่ถูกต้อง`,
        });
      }
      if (!isFiniteNumber(row.orderIndex)) {
        issues.push({
          table: 'subtasks',
          recordId: id,
          field: 'orderIndex',
          code: 'INVALID_STRUCTURE',
          messageTh: `งานย่อย "${id}" ไม่มีลำดับ orderIndex ที่ถูกต้อง`,
        });
      }
      if (!isNonEmptyString(row.createdAt) || !isNonEmptyString(row.updatedAt)) {
        issues.push({
          table: 'subtasks',
          recordId: id,
          field: 'createdAt',
          code: 'INVALID_STRUCTURE',
          messageTh: `งานย่อย "${id}" ไม่มีข้อมูลเวลาสร้าง/อัปเดต`,
        });
      }
    },
  );

  collectValidIds(
    dataset.settings as unknown[],
    'settings',
    issues,
    (row, id) => {
      if (id !== APP_SETTINGS_ID) {
        issues.push({
          table: 'settings',
          recordId: id,
          field: 'id',
          code: 'INVALID_SETTINGS_ID',
          messageTh: `การตั้งค่า "${id}" ต้องคง id เดิมเป็น "${APP_SETTINGS_ID}"`,
        });
      }
      if (row.locale !== 'th-TH') {
        issues.push({
          table: 'settings',
          recordId: id,
          field: 'locale',
          code: 'INVALID_STRUCTURE',
          messageTh: `การตั้งค่า "${id}" มีค่าภาษาหลัก (locale) ไม่ถูกต้อง`,
        });
      }
      if (row.calendarEra !== 'BE' && row.calendarEra !== 'CE') {
        issues.push({
          table: 'settings',
          recordId: id,
          field: 'calendarEra',
          code: 'INVALID_STRUCTURE',
          messageTh: `การตั้งค่า "${id}" มีรูปแบบปีปฏิทินไม่ถูกต้อง`,
        });
      }
      if (row.weekStartsOn !== 1) {
        issues.push({
          table: 'settings',
          recordId: id,
          field: 'weekStartsOn',
          code: 'INVALID_STRUCTURE',
          messageTh: `การตั้งค่า "${id}" มีวันแรกของสัปดาห์ไม่ถูกต้อง`,
        });
      }
      if (row.timezone !== 'Asia/Bangkok') {
        issues.push({
          table: 'settings',
          recordId: id,
          field: 'timezone',
          code: 'INVALID_STRUCTURE',
          messageTh: `การตั้งค่า "${id}" มีเขตเวลาไม่ถูกต้อง`,
        });
      }
      if (!isFiniteNumber(row.schemaVersion) || row.schemaVersion < 1) {
        issues.push({
          table: 'settings',
          recordId: id,
          field: 'schemaVersion',
          code: 'INVALID_STRUCTURE',
          messageTh: `การตั้งค่า "${id}" มี schemaVersion ไม่ถูกต้อง`,
        });
      }
      if (!isNonEmptyString(row.createdAt) || !isNonEmptyString(row.updatedAt)) {
        issues.push({
          table: 'settings',
          recordId: id,
          field: 'createdAt',
          code: 'INVALID_STRUCTURE',
          messageTh: `การตั้งค่า "${id}" ไม่มีข้อมูลเวลาสร้าง/อัปเดต`,
        });
      }
    },
  );

  return {
    valid: issues.length === 0,
    counts,
    totalRecords: sumTableCounts(counts),
    issues,
  };
}
