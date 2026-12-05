import type {
  Milestone,
  MilestoneStatus,
  ProjectStatus,
  Subtask,
  Task,
} from '@/types';

export const PROJECT_STATUS_OPTIONS: ReadonlyArray<{
  value: ProjectStatus;
  label: string;
}> = [
  { value: 'planning', label: 'กำลังวางแผน' },
  { value: 'active', label: 'กำลังดำเนินการ' },
  { value: 'on_hold', label: 'พักไว้ชั่วคราว' },
  { value: 'completed', label: 'เสร็จสมบูรณ์' },
];

export const MILESTONE_STATUS_OPTIONS: ReadonlyArray<{
  value: MilestoneStatus;
  label: string;
}> = [
  { value: 'pending', label: 'รอดำเนินการ' },
  { value: 'in_progress', label: 'กำลังทำ' },
  { value: 'completed', label: 'เสร็จสิ้น' },
];

export function getProjectStatusLabel(status: ProjectStatus): string {
  switch (status) {
    case 'planning':
      return 'กำลังวางแผน';
    case 'active':
      return 'กำลังดำเนินการ';
    case 'on_hold':
      return 'พักไว้ชั่วคราว';
    case 'completed':
      return 'เสร็จสมบูรณ์';
  }
}

export function getMilestoneStatusLabel(status: MilestoneStatus): string {
  switch (status) {
    case 'pending':
      return 'รอดำเนินการ';
    case 'in_progress':
      return 'กำลังทำ';
    case 'completed':
      return 'เสร็จสิ้น';
  }
}

export interface ProjectProgressSummary {
  completedTasks: number;
  totalTasks: number;
  completedMilestones: number;
  totalMilestones: number;
  completedItems: number;
  totalItems: number;
  percentage: number;
}

/**
 * Calculates real project completion percentage from associated tasks and milestones.
 * Each task and each milestone carries equal weight (1 unit).
 */
export function calculateProjectProgress(
  tasks: Task[],
  milestones: Milestone[],
): ProjectProgressSummary {
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === 'done').length;

  const totalMilestones = milestones.length;
  const completedMilestones = milestones.filter(
    (m) => m.status === 'completed',
  ).length;

  const totalItems = totalTasks + totalMilestones;
  const completedItems = completedTasks + completedMilestones;
  const percentage =
    totalItems === 0 ? 0 : Math.round((completedItems / totalItems) * 100);

  return {
    completedTasks,
    totalTasks,
    completedMilestones,
    totalMilestones,
    completedItems,
    totalItems,
    percentage,
  };
}

export interface SubtaskProgressSummary {
  completed: number;
  total: number;
  percentage: number;
}

export function calculateSubtaskProgress(
  subtasks: Subtask[],
): SubtaskProgressSummary {
  const total = subtasks.length;
  const completed = subtasks.filter((s) => s.isCompleted).length;
  const percentage = total === 0 ? 0 : Math.round((completed / total) * 100);

  return { completed, total, percentage };
}
