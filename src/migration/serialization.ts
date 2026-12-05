import {
  MIGRATION_TABLE_LABELS_TH,
  MIGRATION_TABLES,
  type MigrationTableName,
  type TableCounts,
} from './types';

export const RELATIONSHIP_FIELDS_BY_TABLE: Record<
  MigrationTableName,
  readonly string[]
> = {
  semesters: [],
  subjects: ['semesterId'],
  projects: ['subjectId', 'semesterId'],
  milestones: ['projectId'],
  tasks: ['subjectId', 'projectId', 'milestoneId'],
  subtasks: ['taskId'],
  settings: [],
};

export function createEmptyTableCounts(): TableCounts {
  return {
    semesters: 0,
    subjects: 0,
    projects: 0,
    milestones: 0,
    tasks: 0,
    subtasks: 0,
    settings: 0,
  };
}

export function sumTableCounts(counts: TableCounts): number {
  let total = 0;
  for (const table of MIGRATION_TABLES) {
    total += counts[table] ?? 0;
  }
  return total;
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isValidFirestoreDocId(id: string): boolean {
  const trimmed = id.trim();
  if (!trimmed || trimmed !== id) {
    return false;
  }
  if (id.length > 1500) {
    return false;
  }
  if (id.includes('/')) {
    return false;
  }
  if (id === '.' || id === '..') {
    return false;
  }
  if (/^__.*__$/.test(id)) {
    return false;
  }
  return true;
}

export function sanitizeForFirestore<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => sanitizeForFirestore(item)) as unknown as T;
  }

  if (isPlainObject(value)) {
    const cleaned: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value)) {
      if (nested === undefined) {
        continue;
      }
      cleaned[key] = sanitizeForFirestore(nested);
    }
    return cleaned as T;
  }

  return value;
}

export function sanitizeRecordForFirestore(
  record: Record<string, unknown>,
): Record<string, unknown> {
  return sanitizeForFirestore(record);
}

export function areSerializedRecordsEqual(a: unknown, b: unknown): boolean {
  const normA = sanitizeForFirestore(a);
  const normB = sanitizeForFirestore(b);

  if (Object.is(normA, normB)) {
    return true;
  }

  if (typeof normA !== typeof normB || normA === null || normB === null) {
    return false;
  }

  if (Array.isArray(normA) || Array.isArray(normB)) {
    if (!Array.isArray(normA) || !Array.isArray(normB)) {
      return false;
    }
    if (normA.length !== normB.length) {
      return false;
    }
    for (let i = 0; i < normA.length; i += 1) {
      if (!areSerializedRecordsEqual(normA[i], normB[i])) {
        return false;
      }
    }
    return true;
  }

  if (isPlainObject(normA) && isPlainObject(normB)) {
    const keysA = Object.keys(normA).sort();
    const keysB = Object.keys(normB).sort();
    if (keysA.length !== keysB.length) {
      return false;
    }
    for (let i = 0; i < keysA.length; i += 1) {
      const key = keysA[i];
      if (key !== keysB[i]) {
        return false;
      }
      if (!areSerializedRecordsEqual(normA[key], normB[key])) {
        return false;
      }
    }
    return true;
  }

  return false;
}

export function getDifferingRecordFields(
  localRecord: Record<string, unknown>,
  remoteRecord: Record<string, unknown>,
): string[] {
  const normLocal = sanitizeRecordForFirestore(localRecord);
  const normRemote = sanitizeRecordForFirestore(remoteRecord);
  const allKeys = new Set<string>([
    ...Object.keys(normLocal),
    ...Object.keys(normRemote),
  ]);

  const differing: string[] = [];
  for (const key of Array.from(allKeys).sort()) {
    if (!areSerializedRecordsEqual(normLocal[key], normRemote[key])) {
      differing.push(key);
    }
  }
  return differing;
}

export function getRecordDisplayLabel(
  table: MigrationTableName,
  record: Record<string, unknown>,
): string {
  if (typeof record.title === 'string' && record.title.trim()) {
    return record.title.trim();
  }
  if (typeof record.name === 'string' && record.name.trim()) {
    return record.name.trim();
  }
  if (table === 'settings') {
    return MIGRATION_TABLE_LABELS_TH.settings;
  }
  if (typeof record.id === 'string' && record.id.trim()) {
    return record.id.trim();
  }
  return MIGRATION_TABLE_LABELS_TH[table];
}
