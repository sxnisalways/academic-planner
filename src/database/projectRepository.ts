import type {
  ISODateString,
  Milestone,
  MilestoneStatus,
  PastelColorKey,
  Project,
  ProjectStatus,
  TaskPriority,
} from '@/types';
import { db, type AcademicPlannerDatabase } from './db';

export interface CreateProjectInput {
  id?: string;
  title: string;
  description?: string;
  subjectId?: string;
  semesterId?: string;
  status?: ProjectStatus;
  priority?: TaskPriority;
  startDate?: ISODateString;
  dueDate?: ISODateString;
  color?: PastelColorKey;
  isArchived?: boolean;
}

export interface UpdateProjectInput {
  title?: string;
  description?: string | null;
  subjectId?: string | null;
  semesterId?: string | null;
  status?: ProjectStatus;
  priority?: TaskPriority;
  startDate?: ISODateString | null;
  dueDate?: ISODateString | null;
  color?: PastelColorKey | null;
}

export interface CreateMilestoneInput {
  id?: string;
  projectId: string;
  title: string;
  description?: string;
  dueDate?: ISODateString;
  status?: MilestoneStatus;
  orderIndex?: number;
}

export interface UpdateMilestoneInput {
  title?: string;
  description?: string | null;
  dueDate?: ISODateString | null;
  status?: MilestoneStatus;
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

function validateProjectDates(
  startDate?: ISODateString,
  dueDate?: ISODateString,
): void {
  if (startDate && dueDate && startDate > dueDate) {
    throw new Error('วันเริ่มต้นโปรเจกต์ต้องไม่หลังวันครบกำหนดส่ง');
  }
}

export async function getAllProjects(
  options: { includeArchived?: boolean } = {},
  database: AcademicPlannerDatabase = db,
): Promise<Project[]> {
  const { includeArchived = false } = options;
  const projects = await database.projects.toArray();
  return projects
    .filter((project) => includeArchived || !project.isArchived)
    .sort((a, b) => {
      const dateA = a.dueDate ?? '9999-12-31';
      const dateB = b.dueDate ?? '9999-12-31';
      if (dateA !== dateB) {
        return dateA.localeCompare(dateB);
      }
      return b.updatedAt.localeCompare(a.updatedAt);
    });
}

export async function getProjectById(
  id: string,
  database: AcademicPlannerDatabase = db,
): Promise<Project | undefined> {
  return database.projects.get(id);
}

export async function createProject(
  input: CreateProjectInput,
  database: AcademicPlannerDatabase = db,
): Promise<Project> {
  const title = input.title.trim();
  if (!title) {
    throw new Error('กรุณาระบุชื่อโปรเจกต์');
  }

  const startDate = normalizeOptionalString(input.startDate);
  const dueDate = normalizeOptionalString(input.dueDate);
  validateProjectDates(startDate, dueDate);

  const subjectId = normalizeOptionalString(input.subjectId);
  let semesterId = normalizeOptionalString(input.semesterId);
  const nowIso = new Date().toISOString();
  const id = input.id ?? generateId('project');

  return database.transaction(
    'rw',
    [database.projects, database.subjects, database.semesters],
    async () => {
      if (subjectId) {
        const subject = await database.subjects.get(subjectId);
        if (!subject) {
          throw new Error('ไม่พบรายวิชาที่เลือก');
        }
        if (!semesterId && subject.semesterId) {
          semesterId = subject.semesterId;
        }
      }

      if (semesterId) {
        const semester = await database.semesters.get(semesterId);
        if (!semester) {
          throw new Error('ไม่พบภาคการศึกษาที่เลือก');
        }
      }

      const project: Project = {
        id,
        title,
        description: normalizeOptionalString(input.description),
        subjectId,
        semesterId,
        status: input.status ?? 'active',
        priority: input.priority ?? 'medium',
        startDate,
        dueDate,
        color: input.color,
        isArchived: input.isArchived ?? false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      await database.projects.add(project);
      return project;
    },
  );
}

export async function updateProject(
  id: string,
  updates: UpdateProjectInput,
  database: AcademicPlannerDatabase = db,
): Promise<Project> {
  const nowIso = new Date().toISOString();

  return database.transaction(
    'rw',
    [database.projects, database.subjects, database.semesters],
    async () => {
      const existing = await database.projects.get(id);
      if (!existing) {
        throw new Error('ไม่พบโปรเจกต์ที่ต้องการแก้ไข');
      }

      const title =
        updates.title !== undefined ? updates.title.trim() : existing.title;
      if (!title) {
        throw new Error('กรุณาระบุชื่อโปรเจกต์');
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

      const nextSemesterId =
        updates.semesterId !== undefined
          ? normalizeOptionalString(updates.semesterId)
          : existing.semesterId;
      if (nextSemesterId) {
        const semester = await database.semesters.get(nextSemesterId);
        if (!semester) {
          throw new Error('ไม่พบภาคการศึกษาที่เลือก');
        }
      }

      const nextStartDate =
        updates.startDate !== undefined
          ? normalizeOptionalString(updates.startDate)
          : existing.startDate;
      const nextDueDate =
        updates.dueDate !== undefined
          ? normalizeOptionalString(updates.dueDate)
          : existing.dueDate;
      validateProjectDates(nextStartDate, nextDueDate);

      const updated: Project = {
        ...existing,
        title,
        description:
          updates.description !== undefined
            ? normalizeOptionalString(updates.description)
            : existing.description,
        subjectId: nextSubjectId,
        semesterId: nextSemesterId,
        status: updates.status ?? existing.status,
        priority: updates.priority ?? existing.priority,
        startDate: nextStartDate,
        dueDate: nextDueDate,
        color:
          updates.color !== undefined
            ? (updates.color ?? undefined)
            : existing.color,
        updatedAt: nowIso,
      };

      await database.projects.put(updated);
      return updated;
    },
  );
}

export async function archiveProject(
  id: string,
  database: AcademicPlannerDatabase = db,
): Promise<Project> {
  const nowIso = new Date().toISOString();
  return database.transaction('rw', database.projects, async () => {
    const existing = await database.projects.get(id);
    if (!existing) {
      throw new Error('ไม่พบโปรเจกต์ที่ต้องการเก็บเข้าคลัง');
    }
    const updated: Project = {
      ...existing,
      isArchived: true,
      updatedAt: nowIso,
    };
    await database.projects.put(updated);
    return updated;
  });
}

export async function restoreProject(
  id: string,
  database: AcademicPlannerDatabase = db,
): Promise<Project> {
  const nowIso = new Date().toISOString();
  return database.transaction('rw', database.projects, async () => {
    const existing = await database.projects.get(id);
    if (!existing) {
      throw new Error('ไม่พบโปรเจกต์ที่ต้องการกู้คืน');
    }
    const updated: Project = {
      ...existing,
      isArchived: false,
      updatedAt: nowIso,
    };
    await database.projects.put(updated);
    return updated;
  });
}

/**
 * Deletes a project and its milestones while preserving all associated tasks
 * by unlinking their projectId and milestoneId references.
 */
export async function deleteProject(
  id: string,
  database: AcademicPlannerDatabase = db,
): Promise<void> {
  const nowIso = new Date().toISOString();

  await database.transaction(
    'rw',
    [database.projects, database.milestones, database.tasks],
    async () => {
      const associatedTasks = await database.tasks
        .where('projectId')
        .equals(id)
        .toArray();

      for (const task of associatedTasks) {
        await database.tasks.put({
          ...task,
          projectId: undefined,
          milestoneId: undefined,
          updatedAt: nowIso,
        });
      }

      await database.milestones.where('projectId').equals(id).delete();
      await database.projects.delete(id);
    },
  );
}

export async function getAllMilestones(
  database: AcademicPlannerDatabase = db,
): Promise<Milestone[]> {
  return database.milestones.toArray();
}

export async function getMilestonesByProjectId(
  projectId: string,
  database: AcademicPlannerDatabase = db,
): Promise<Milestone[]> {
  const milestones = await database.milestones
    .where('projectId')
    .equals(projectId)
    .toArray();
  return milestones.sort((a, b) => {
    const dateA = a.dueDate ?? '9999-12-31';
    const dateB = b.dueDate ?? '9999-12-31';
    if (dateA !== dateB) {
      return dateA.localeCompare(dateB);
    }
    return a.orderIndex - b.orderIndex;
  });
}

export async function createMilestone(
  input: CreateMilestoneInput,
  database: AcademicPlannerDatabase = db,
): Promise<Milestone> {
  const title = input.title.trim();
  if (!title) {
    throw new Error('กรุณาระบุชื่อไมล์สโตน');
  }

  const nowIso = new Date().toISOString();
  const id = input.id ?? generateId('milestone');
  const status: MilestoneStatus = input.status ?? 'pending';

  return database.transaction(
    'rw',
    [database.milestones, database.projects],
    async () => {
      const project = await database.projects.get(input.projectId);
      if (!project) {
        throw new Error('ไม่พบโปรเจกต์ที่ต้องการเพิ่มไมล์สโตน');
      }

      const existing = await database.milestones
        .where('projectId')
        .equals(input.projectId)
        .toArray();
      const maxOrder = existing.reduce(
        (max, item) => Math.max(max, item.orderIndex),
        -1,
      );

      const milestone: Milestone = {
        id,
        projectId: input.projectId,
        title,
        description: normalizeOptionalString(input.description),
        dueDate: normalizeOptionalString(input.dueDate),
        status,
        orderIndex: input.orderIndex ?? maxOrder + 1,
        completedAt: status === 'completed' ? nowIso : undefined,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      await database.milestones.add(milestone);
      return milestone;
    },
  );
}

export async function updateMilestone(
  id: string,
  updates: UpdateMilestoneInput,
  database: AcademicPlannerDatabase = db,
): Promise<Milestone> {
  const nowIso = new Date().toISOString();

  return database.transaction('rw', database.milestones, async () => {
    const existing = await database.milestones.get(id);
    if (!existing) {
      throw new Error('ไม่พบไมล์สโตนที่ต้องการแก้ไข');
    }

    const title =
      updates.title !== undefined ? updates.title.trim() : existing.title;
    if (!title) {
      throw new Error('กรุณาระบุชื่อไมล์สโตน');
    }

    const nextStatus = updates.status ?? existing.status;
    let nextCompletedAt = existing.completedAt;
    if (nextStatus === 'completed' && existing.status !== 'completed') {
      nextCompletedAt = nowIso;
    } else if (nextStatus !== 'completed') {
      nextCompletedAt = undefined;
    }

    const updated: Milestone = {
      ...existing,
      title,
      description:
        updates.description !== undefined
          ? normalizeOptionalString(updates.description)
          : existing.description,
      dueDate:
        updates.dueDate !== undefined
          ? normalizeOptionalString(updates.dueDate)
          : existing.dueDate,
      status: nextStatus,
      orderIndex: updates.orderIndex ?? existing.orderIndex,
      completedAt: nextCompletedAt,
      updatedAt: nowIso,
    };

    await database.milestones.put(updated);
    return updated;
  });
}

export async function toggleMilestoneCompleted(
  id: string,
  database: AcademicPlannerDatabase = db,
): Promise<Milestone> {
  const existing = await database.milestones.get(id);
  if (!existing) {
    throw new Error('ไม่พบไมล์สโตนที่ต้องการอัปเดต');
  }
  const nextStatus: MilestoneStatus =
    existing.status === 'completed' ? 'pending' : 'completed';
  return updateMilestone(id, { status: nextStatus }, database);
}

export async function deleteMilestone(
  id: string,
  database: AcademicPlannerDatabase = db,
): Promise<void> {
  const nowIso = new Date().toISOString();

  await database.transaction(
    'rw',
    [database.milestones, database.tasks],
    async () => {
      const linkedTasks = await database.tasks
        .where('milestoneId')
        .equals(id)
        .toArray();
      for (const task of linkedTasks) {
        await database.tasks.put({
          ...task,
          milestoneId: undefined,
          updatedAt: nowIso,
        });
      }
      await database.milestones.delete(id);
    },
  );
}
