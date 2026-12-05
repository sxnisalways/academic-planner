import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  getAllMilestones,
  getAllProjects,
  getAllSubjects,
  getAllSubtasks,
  getAllTasks,
  getAppSettings,
  getSemesters,
} from '@/database';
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
import { sortSemestersList } from '@/utils';

export interface AcademicDataState {
  semesters: Semester[];
  activeSemesters: Semester[];
  archivedSemesters: Semester[];
  currentSemester: Semester | undefined;
  subjects: Subject[];
  projects: Project[];
  activeProjects: Project[];
  archivedProjects: Project[];
  milestones: Milestone[];
  tasks: Task[];
  subtasks: Subtask[];
  settings: AppSettings | undefined;
  counts: DatabaseStoreCounts;
  semesterById: Map<string, Semester>;
  subjectById: Map<string, Subject>;
  projectById: Map<string, Project>;
  milestoneById: Map<string, Milestone>;
  subtasksByTaskId: Map<string, Subtask[]>;
  milestonesByProjectId: Map<string, Milestone[]>;
  tasksByProjectId: Map<string, Task[]>;
  isLoading: boolean;
}

const EMPTY_COUNTS: DatabaseStoreCounts = {
  semesters: 0,
  subjects: 0,
  projects: 0,
  milestones: 0,
  tasks: 0,
  subtasks: 0,
  settings: 0,
};

export function useAcademicData(): AcademicDataState {
  const raw = useLiveQuery(async () => {
    const [
      allSemesters,
      subjects,
      projects,
      milestones,
      tasks,
      subtasks,
      settings,
    ] = await Promise.all([
      getSemesters({ includeArchived: true }),
      getAllSubjects(),
      getAllProjects({ includeArchived: true }),
      getAllMilestones(),
      getAllTasks(),
      getAllSubtasks(),
      getAppSettings(),
    ]);

    return {
      semesters: sortSemestersList(allSemesters),
      subjects,
      projects,
      milestones,
      tasks,
      subtasks,
      settings,
    };
  }, []);

  return useMemo<AcademicDataState>(() => {
    if (!raw) {
      return {
        semesters: [],
        activeSemesters: [],
        archivedSemesters: [],
        currentSemester: undefined,
        subjects: [],
        projects: [],
        activeProjects: [],
        archivedProjects: [],
        milestones: [],
        tasks: [],
        subtasks: [],
        settings: undefined,
        counts: EMPTY_COUNTS,
        semesterById: new Map(),
        subjectById: new Map(),
        projectById: new Map(),
        milestoneById: new Map(),
        subtasksByTaskId: new Map(),
        milestonesByProjectId: new Map(),
        tasksByProjectId: new Map(),
        isLoading: true,
      };
    }

    const activeSemesters = raw.semesters.filter((s) => !s.isArchived);
    const archivedSemesters = raw.semesters.filter((s) => s.isArchived);
    const currentSemester = activeSemesters.find((s) => s.isCurrent);
    const activeProjects = raw.projects.filter((p) => !p.isArchived);
    const archivedProjects = raw.projects.filter((p) => p.isArchived);

    const semesterById = new Map(raw.semesters.map((s) => [s.id, s]));
    const subjectById = new Map(raw.subjects.map((s) => [s.id, s]));
    const projectById = new Map(raw.projects.map((p) => [p.id, p]));
    const milestoneById = new Map(raw.milestones.map((m) => [m.id, m]));

    const subtasksByTaskId = new Map<string, Subtask[]>();
    for (const sub of raw.subtasks) {
      const list = subtasksByTaskId.get(sub.taskId) ?? [];
      list.push(sub);
      subtasksByTaskId.set(sub.taskId, list);
    }
    for (const [taskId, list] of subtasksByTaskId.entries()) {
      list.sort((a, b) => a.orderIndex - b.orderIndex);
      subtasksByTaskId.set(taskId, list);
    }

    const milestonesByProjectId = new Map<string, Milestone[]>();
    for (const ms of raw.milestones) {
      const list = milestonesByProjectId.get(ms.projectId) ?? [];
      list.push(ms);
      milestonesByProjectId.set(ms.projectId, list);
    }
    for (const [projectId, list] of milestonesByProjectId.entries()) {
      list.sort((a, b) => {
        const dA = a.dueDate ?? '9999-12-31';
        const dB = b.dueDate ?? '9999-12-31';
        return dA !== dB ? dA.localeCompare(dB) : a.orderIndex - b.orderIndex;
      });
      milestonesByProjectId.set(projectId, list);
    }

    const tasksByProjectId = new Map<string, Task[]>();
    for (const task of raw.tasks) {
      if (!task.projectId) {
        continue;
      }
      const list = tasksByProjectId.get(task.projectId) ?? [];
      list.push(task);
      tasksByProjectId.set(task.projectId, list);
    }

    return {
      semesters: raw.semesters,
      activeSemesters,
      archivedSemesters,
      currentSemester,
      subjects: raw.subjects,
      projects: raw.projects,
      activeProjects,
      archivedProjects,
      milestones: raw.milestones,
      tasks: raw.tasks,
      subtasks: raw.subtasks,
      settings: raw.settings,
      counts: {
        semesters: raw.semesters.length,
        subjects: raw.subjects.length,
        projects: raw.projects.length,
        milestones: raw.milestones.length,
        tasks: raw.tasks.length,
        subtasks: raw.subtasks.length,
        settings: raw.settings ? 1 : 0,
      },
      semesterById,
      subjectById,
      projectById,
      milestoneById,
      subtasksByTaskId,
      milestonesByProjectId,
      tasksByProjectId,
      isLoading: false,
    };
  }, [raw]);
}
