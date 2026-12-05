import type {
  ISODateString,
  Milestone,
  PastelColorKey,
  Project,
  Subject,
  Task,
  TaskPriority,
} from '@/types';
import { calculateProjectProgress } from './projects';
import { isTaskOverdue } from './tasks';

export interface SubjectStatisticRow {
  subjectId: string | null;
  label: string;
  code?: string;
  color: PastelColorKey;
  total: number;
  completed: number;
  incomplete: number;
  overdue: number;
}

export interface PriorityStatisticRow {
  priority: TaskPriority;
  label: string;
  total: number;
  incomplete: number;
}

export interface ProjectStatisticRow {
  projectId: string;
  title: string;
  color: PastelColorKey;
  percentage: number;
  completedItems: number;
  totalItems: number;
}

export interface AcademicStatistics {
  totalTasks: number;
  completedTasks: number;
  incompleteTasks: number;
  overdueTasks: number;
  completionRate: number;
  bySubject: SubjectStatisticRow[];
  byPriority: PriorityStatisticRow[];
  projectProgress: ProjectStatisticRow[];
}

export function computeAcademicStatistics(params: {
  tasks: Task[];
  subjects: Subject[];
  projects: Project[];
  milestones: Milestone[];
  todayIso: ISODateString;
}): AcademicStatistics {
  const { tasks, subjects, projects, milestones, todayIso } = params;

  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === 'done').length;
  const incompleteTasks = totalTasks - completedTasks;
  const overdueTasks = tasks.filter((t) => isTaskOverdue(t, todayIso)).length;
  const completionRate =
    totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100);

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const subjectAgg = new Map<string, SubjectStatisticRow>();

  for (const task of tasks) {
    const subject = task.subjectId ? subjectMap.get(task.subjectId) : undefined;
    const key = subject ? subject.id : '__unassigned__';
    const existing = subjectAgg.get(key) ?? {
      subjectId: subject ? subject.id : null,
      label: subject ? subject.name : 'ไม่ระบุรายวิชา',
      code: subject?.code,
      color: subject?.color ?? 'stone',
      total: 0,
      completed: 0,
      incomplete: 0,
      overdue: 0,
    };

    existing.total += 1;
    if (task.status === 'done') {
      existing.completed += 1;
    } else {
      existing.incomplete += 1;
      if (isTaskOverdue(task, todayIso)) {
        existing.overdue += 1;
      }
    }
    subjectAgg.set(key, existing);
  }

  const bySubject = Array.from(subjectAgg.values()).sort(
    (a, b) => b.total - a.total || a.label.localeCompare(b.label),
  );

  const byPriority: PriorityStatisticRow[] = [
    {
      priority: 'high',
      label: 'สำคัญสูง',
      total: tasks.filter((t) => t.priority === 'high').length,
      incomplete: tasks.filter(
        (t) => t.priority === 'high' && t.status !== 'done',
      ).length,
    },
    {
      priority: 'medium',
      label: 'ปานกลาง',
      total: tasks.filter((t) => t.priority === 'medium').length,
      incomplete: tasks.filter(
        (t) => t.priority === 'medium' && t.status !== 'done',
      ).length,
    },
    {
      priority: 'low',
      label: 'ต่ำ',
      total: tasks.filter((t) => t.priority === 'low').length,
      incomplete: tasks.filter(
        (t) => t.priority === 'low' && t.status !== 'done',
      ).length,
    },
  ];

  const activeProjects = projects.filter((p) => !p.isArchived);
  const projectProgress: ProjectStatisticRow[] = activeProjects.map(
    (project) => {
      const pTasks = tasks.filter((t) => t.projectId === project.id);
      const pMilestones = milestones.filter((m) => m.projectId === project.id);
      const progress = calculateProjectProgress(pTasks, pMilestones);
      const subject = project.subjectId
        ? subjectMap.get(project.subjectId)
        : undefined;

      return {
        projectId: project.id,
        title: project.title,
        color: project.color ?? subject?.color ?? 'sage',
        percentage: progress.percentage,
        completedItems: progress.completedItems,
        totalItems: progress.totalItems,
      };
    },
  );

  return {
    totalTasks,
    completedTasks,
    incompleteTasks,
    overdueTasks,
    completionRate,
    bySubject,
    byPriority,
    projectProgress,
  };
}
