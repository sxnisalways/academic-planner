import type {
  ISODateString,
  Subtask,
  Task,
  TaskCategory,
  TaskLink,
  TaskPriority,
  TaskStatus,
} from '@/types';
import { db, type AcademicPlannerDatabase } from './db';

export interface CreateTaskInput {
  id?: string;
  title: string;
  description?: string;
  category?: TaskCategory;
  status?: TaskStatus;
  priority?: TaskPriority;
  subjectId?: string;
  projectId?: string;
  milestoneId?: string;
  dueDate?: ISODateString;
  dueTime?: string;
  scheduledDate?: ISODateString;
  estimatedMinutes?: number;
  links?: TaskLink[];
  orderIndex?: number;
}

export interface UpdateTaskInput {
  title?: string;
  description?: string | null;
  category?: TaskCategory;
  status?: TaskStatus;
  priority?: TaskPriority;
  subjectId?: string | null;
  projectId?: string | null;
  milestoneId?: string | null;
  dueDate?: ISODateString | null;
  dueTime?: string | null;
  scheduledDate?: ISODateString | null;
  estimatedMinutes?: number | null;
  links?: TaskLink[] | null;
  orderIndex?: number;
}

export interface CreateSubtaskInput {
  id?: string;
  taskId: string;
  title: string;
  isCompleted?: boolean;
  orderIndex?: number;
}

export interface UpdateSubtaskInput {
  title?: string;
  isCompleted?: boolean;
  orderIndex?: number;
}

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeOptionalString(value?: string | null): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function validateDueTime(dueTime?: string): void {
  if (dueTime !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(dueTime)) {
    throw new Error('รูปแบบเวลาต้องเป็น HH:mm (เช่น 23:59)');
  }
}

function sanitizeLinks(links?: TaskLink[] | null): TaskLink[] | undefined {
  if (!links || links.length === 0) {
    return undefined;
  }

  const cleaned: TaskLink[] = [];
  for (const item of links) {
    const url = item.url.trim();
    const label = normalizeOptionalString(item.label);
    if (!url && !label) {
      continue;
    }
    if (!url) {
      throw new Error('กรุณาระบุลิงก์ URL ให้ครบถ้วน');
    }
    cleaned.push(label ? { label, url } : { url });
  }

  return cleaned.length > 0 ? cleaned : undefined;
}

function validateEstimatedMinutes(minutes?: number | null): number | undefined {
  if (minutes === undefined || minutes === null) {
    return undefined;
  }
  if (!Number.isFinite(minutes) || minutes < 0) {
    throw new Error('เวลาโดยประมาณต้องเป็นตัวเลขที่มากกว่าหรือเท่ากับ 0');
  }
  return Math.round(minutes);
}

export async function getAllTasks(
  database: AcademicPlannerDatabase = db,
): Promise<Task[]> {
  return database.tasks.toArray();
}

export async function getTaskById(
  id: string,
  database: AcademicPlannerDatabase = db,
): Promise<Task | undefined> {
  return database.tasks.get(id);
}

export async function getTasksByProjectId(
  projectId: string,
  database: AcademicPlannerDatabase = db,
): Promise<Task[]> {
  return database.tasks.where('projectId').equals(projectId).toArray();
}

export async function createTask(
  input: CreateTaskInput,
  database: AcademicPlannerDatabase = db,
): Promise<Task> {
  const title = input.title.trim();
  if (!title) {
    throw new Error('กรุณาระบุชื่องาน');
  }

  const dueDate = normalizeOptionalString(input.dueDate);
  const dueTime = normalizeOptionalString(input.dueTime);
  const scheduledDate = normalizeOptionalString(input.scheduledDate);
  validateDueTime(dueTime);

  const estimatedMinutes = validateEstimatedMinutes(input.estimatedMinutes);
  const links = sanitizeLinks(input.links);
  const subjectId = normalizeOptionalString(input.subjectId);
  const projectId = normalizeOptionalString(input.projectId);
  const milestoneId = normalizeOptionalString(input.milestoneId);

  const nowIso = new Date().toISOString();
  const status: TaskStatus = input.status ?? 'todo';
  const id = input.id ?? generateId('task');

  return database.transaction(
    'rw',
    [database.tasks, database.subjects, database.projects, database.milestones],
    async () => {
      if (subjectId) {
        const subject = await database.subjects.get(subjectId);
        if (!subject) {
          throw new Error('ไม่พบรายวิชาที่เลือก');
        }
      }

      if (projectId) {
        const project = await database.projects.get(projectId);
        if (!project) {
          throw new Error('ไม่พบโปรเจกต์ที่เลือก');
        }
      }

      if (milestoneId) {
        const milestone = await database.milestones.get(milestoneId);
        if (!milestone) {
          throw new Error('ไม่พบไมล์สโตนที่เลือก');
        }
        if (projectId && milestone.projectId !== projectId) {
          throw new Error('ไมล์สโตนที่เลือกไม่ได้อยู่ในโปรเจกต์ที่กำหนด');
        }
      }

      const existingCount =
        input.orderIndex !== undefined
          ? input.orderIndex
          : await database.tasks.count();

      const task: Task = {
        id,
        title,
        description: normalizeOptionalString(input.description),
        category: input.category ?? 'homework',
        status,
        priority: input.priority ?? 'medium',
        subjectId,
        projectId,
        milestoneId,
        dueDate,
        dueTime,
        scheduledDate,
        estimatedMinutes,
        links,
        orderIndex: existingCount,
        completedAt: status === 'done' ? nowIso : undefined,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      await database.tasks.add(task);
      return task;
    },
  );
}

export async function updateTask(
  id: string,
  updates: UpdateTaskInput,
  database: AcademicPlannerDatabase = db,
): Promise<Task> {
  const nowIso = new Date().toISOString();

  return database.transaction(
    'rw',
    [database.tasks, database.subjects, database.projects, database.milestones],
    async () => {
      const existing = await database.tasks.get(id);
      if (!existing) {
        throw new Error('ไม่พบงานที่ต้องการแก้ไข');
      }

      const title =
        updates.title !== undefined ? updates.title.trim() : existing.title;
      if (!title) {
        throw new Error('กรุณาระบุชื่องาน');
      }

      const nextSubjectId =
        updates.subjectId !== undefined
          ? normalizeOptionalString(updates.subjectId)
          : existing.subjectId;
      if (nextSubjectId) {
        const subject = await database.subjects.get(nextSubjectId);
        if (!subject) {
          throw new Error('ไม่พบรายวิชาที่เลือก');
        }
      }

      const nextProjectId =
        updates.projectId !== undefined
          ? normalizeOptionalString(updates.projectId)
          : existing.projectId;
      if (nextProjectId) {
        const project = await database.projects.get(nextProjectId);
        if (!project) {
          throw new Error('ไม่พบโปรเจกต์ที่เลือก');
        }
      }

      let nextMilestoneId =
        updates.milestoneId !== undefined
          ? normalizeOptionalString(updates.milestoneId)
          : existing.milestoneId;
      if (nextMilestoneId) {
        const milestone = await database.milestones.get(nextMilestoneId);
        if (!milestone) {
          throw new Error('ไม่พบไมล์สโตนที่เลือก');
        }
        if (!nextProjectId || milestone.projectId !== nextProjectId) {
          if (updates.milestoneId !== undefined) {
            throw new Error('ไมล์สโตนที่เลือกไม่ได้อยู่ในโปรเจกต์ที่กำหนด');
          }
          nextMilestoneId = undefined;
        }
      }

      const nextDueDate =
        updates.dueDate !== undefined
          ? normalizeOptionalString(updates.dueDate)
          : existing.dueDate;
      const nextDueTime =
        updates.dueTime !== undefined
          ? normalizeOptionalString(updates.dueTime)
          : existing.dueTime;
      validateDueTime(nextDueTime);

      const nextScheduledDate =
        updates.scheduledDate !== undefined
          ? normalizeOptionalString(updates.scheduledDate)
          : existing.scheduledDate;

      const nextEstimatedMinutes =
        updates.estimatedMinutes !== undefined
          ? validateEstimatedMinutes(updates.estimatedMinutes)
          : existing.estimatedMinutes;

      const nextLinks =
        updates.links !== undefined
          ? sanitizeLinks(updates.links)
          : existing.links;

      const nextStatus = updates.status ?? existing.status;
      let nextCompletedAt = existing.completedAt;
      if (nextStatus === 'done' && existing.status !== 'done') {
        nextCompletedAt = nowIso;
      } else if (nextStatus !== 'done') {
        nextCompletedAt = undefined;
      }

      const updated: Task = {
        ...existing,
        title,
        description:
          updates.description !== undefined
            ? normalizeOptionalString(updates.description)
            : existing.description,
        category: updates.category ?? existing.category,
        status: nextStatus,
        priority: updates.priority ?? existing.priority,
        subjectId: nextSubjectId,
        projectId: nextProjectId,
        milestoneId: nextMilestoneId,
        dueDate: nextDueDate,
        dueTime: nextDueTime,
        scheduledDate: nextScheduledDate,
        estimatedMinutes: nextEstimatedMinutes,
        links: nextLinks,
        orderIndex: updates.orderIndex ?? existing.orderIndex,
        completedAt: nextCompletedAt,
        updatedAt: nowIso,
      };

      await database.tasks.put(updated);
      return updated;
    },
  );
}

export async function toggleTaskCompleted(
  id: string,
  database: AcademicPlannerDatabase = db,
): Promise<Task> {
  const existing = await database.tasks.get(id);
  if (!existing) {
    throw new Error('ไม่พบงานที่ต้องการอัปเดต');
  }

  const nextStatus: TaskStatus = existing.status === 'done' ? 'todo' : 'done';
  return updateTask(id, { status: nextStatus }, database);
}

export async function deleteTask(
  id: string,
  database: AcademicPlannerDatabase = db,
): Promise<void> {
  await database.transaction(
    'rw',
    [database.tasks, database.subtasks],
    async () => {
      await database.subtasks.where('taskId').equals(id).delete();
      await database.tasks.delete(id);
    },
  );
}

export async function getAllSubtasks(
  database: AcademicPlannerDatabase = db,
): Promise<Subtask[]> {
  return database.subtasks.toArray();
}

export async function getSubtasksByTaskId(
  taskId: string,
  database: AcademicPlannerDatabase = db,
): Promise<Subtask[]> {
  const subtasks = await database.subtasks
    .where('taskId')
    .equals(taskId)
    .toArray();
  return subtasks.sort((a, b) => a.orderIndex - b.orderIndex);
}

export async function createSubtask(
  input: CreateSubtaskInput,
  database: AcademicPlannerDatabase = db,
): Promise<Subtask> {
  const title = input.title.trim();
  if (!title) {
    throw new Error('กรุณาระบุชื่องานย่อย');
  }

  const nowIso = new Date().toISOString();
  const id = input.id ?? generateId('subtask');

  return database.transaction(
    'rw',
    [database.subtasks, database.tasks],
    async () => {
      const parentTask = await database.tasks.get(input.taskId);
      if (!parentTask) {
        throw new Error('ไม่พบงานหลักที่เชื่อมโยงกับงานย่อยนี้');
      }

      const existing = await database.subtasks
        .where('taskId')
        .equals(input.taskId)
        .toArray();
      const maxOrder = existing.reduce(
        (max, item) => Math.max(max, item.orderIndex),
        -1,
      );

      const isCompleted = input.isCompleted ?? false;
      const subtask: Subtask = {
        id,
        taskId: input.taskId,
        title,
        isCompleted,
        orderIndex: input.orderIndex ?? maxOrder + 1,
        completedAt: isCompleted ? nowIso : undefined,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      await database.subtasks.add(subtask);
      return subtask;
    },
  );
}

export async function updateSubtask(
  id: string,
  updates: UpdateSubtaskInput,
  database: AcademicPlannerDatabase = db,
): Promise<Subtask> {
  const nowIso = new Date().toISOString();

  return database.transaction('rw', database.subtasks, async () => {
    const existing = await database.subtasks.get(id);
    if (!existing) {
      throw new Error('ไม่พบงานย่อยที่ต้องการแก้ไข');
    }

    const title =
      updates.title !== undefined ? updates.title.trim() : existing.title;
    if (!title) {
      throw new Error('กรุณาระบุชื่องานย่อย');
    }

    const isCompleted =
      updates.isCompleted !== undefined
        ? updates.isCompleted
        : existing.isCompleted;

    const updated: Subtask = {
      ...existing,
      title,
      isCompleted,
      orderIndex: updates.orderIndex ?? existing.orderIndex,
      completedAt:
        isCompleted && !existing.isCompleted
          ? nowIso
          : !isCompleted
            ? undefined
            : existing.completedAt,
      updatedAt: nowIso,
    };

    await database.subtasks.put(updated);
    return updated;
  });
}

export async function toggleSubtaskCompleted(
  id: string,
  database: AcademicPlannerDatabase = db,
): Promise<Subtask> {
  const existing = await database.subtasks.get(id);
  if (!existing) {
    throw new Error('ไม่พบงานย่อยที่ต้องการอัปเดต');
  }
  return updateSubtask(id, { isCompleted: !existing.isCompleted }, database);
}

export async function deleteSubtask(
  id: string,
  database: AcademicPlannerDatabase = db,
): Promise<void> {
  await database.subtasks.delete(id);
}
