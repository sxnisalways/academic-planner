import type {
  ISODateString,
  Milestone,
  Task,
  TaskCategory,
  TaskPriority,
  TaskStatus,
} from '@/types';
import { addDays } from './date';

export const TASK_CATEGORY_OPTIONS: ReadonlyArray<{
  value: TaskCategory;
  label: string;
}> = [
  { value: 'homework', label: 'การบ้าน' },
  { value: 'report', label: 'รายงาน' },
  { value: 'exam', label: 'สอบ' },
  { value: 'lab', label: 'แล็บ / ปฏิบัติการ' },
  { value: 'class_activity', label: 'เรียน / กิจกรรมวิชาการ' },
  { value: 'project', label: 'โปรเจกต์' },
  { value: 'reading', label: 'อ่านหนังสือ / ทบทวน' },
  { value: 'other', label: 'อื่นๆ' },
];

export const TASK_STATUS_OPTIONS: ReadonlyArray<{
  value: TaskStatus;
  label: string;
}> = [
  { value: 'todo', label: 'ยังไม่เริ่ม' },
  { value: 'in_progress', label: 'กำลังทำ' },
  { value: 'waiting', label: 'รอติดตาม' },
  { value: 'done', label: 'เสร็จแล้ว' },
];

export const TASK_PRIORITY_OPTIONS: ReadonlyArray<{
  value: TaskPriority;
  label: string;
}> = [
  { value: 'high', label: 'สูง' },
  { value: 'medium', label: 'ปานกลาง' },
  { value: 'low', label: 'ต่ำ' },
];

export function getTaskCategoryLabel(category: TaskCategory): string {
  switch (category) {
    case 'homework':
      return 'การบ้าน';
    case 'report':
      return 'รายงาน';
    case 'assignment':
      return 'งานมอบหมาย';
    case 'exam':
      return 'สอบ';
    case 'lab':
      return 'แล็บ / ปฏิบัติการ';
    case 'class_activity':
      return 'เรียน / กิจกรรมวิชาการ';
    case 'project':
    case 'project_task':
      return 'โปรเจกต์';
    case 'reading':
      return 'อ่านหนังสือ / ทบทวน';
    case 'other':
      return 'อื่นๆ';
  }
}

export function getTaskStatusLabel(status: TaskStatus): string {
  switch (status) {
    case 'todo':
      return 'ยังไม่เริ่ม';
    case 'in_progress':
      return 'กำลังทำ';
    case 'waiting':
      return 'รอติดตาม';
    case 'done':
      return 'เสร็จแล้ว';
  }
}

export function getTaskPriorityLabel(priority: TaskPriority): string {
  switch (priority) {
    case 'high':
      return 'สูง';
    case 'medium':
      return 'ปานกลาง';
    case 'low':
      return 'ต่ำ';
  }
}

export function getPriorityWeight(priority: TaskPriority): number {
  switch (priority) {
    case 'high':
      return 3;
    case 'medium':
      return 2;
    case 'low':
      return 1;
  }
}

export type DeadlineBucket =
  | 'completed'
  | 'overdue'
  | 'due_today'
  | 'due_soon'
  | 'future'
  | 'no_due_date';

export function isTaskOverdue(task: Task, todayIso: ISODateString): boolean {
  return (
    task.status !== 'done' &&
    Boolean(task.dueDate) &&
    (task.dueDate as string) < todayIso
  );
}

export function getTaskDeadlineBucket(
  task: Task,
  todayIso: ISODateString,
): DeadlineBucket {
  if (task.status === 'done') {
    return 'completed';
  }
  if (!task.dueDate) {
    return 'no_due_date';
  }
  if (task.dueDate < todayIso) {
    return 'overdue';
  }
  if (task.dueDate === todayIso) {
    return 'due_today';
  }
  if (task.dueDate <= addDays(todayIso, 3)) {
    return 'due_soon';
  }
  return 'future';
}

export function compareTasksChronologically(a: Task, b: Task): number {
  const dateA = a.dueDate ?? a.scheduledDate ?? '9999-12-31';
  const dateB = b.dueDate ?? b.scheduledDate ?? '9999-12-31';
  if (dateA !== dateB) {
    return dateA.localeCompare(dateB);
  }
  const timeA = a.dueTime ?? '99:99';
  const timeB = b.dueTime ?? '99:99';
  if (timeA !== timeB) {
    return timeA.localeCompare(timeB);
  }
  const prioDiff =
    getPriorityWeight(b.priority) - getPriorityWeight(a.priority);
  if (prioDiff !== 0) {
    return prioDiff;
  }
  return a.orderIndex - b.orderIndex;
}

export function getTasksForPlannerDay(
  tasks: Task[],
  selectedDateIso: ISODateString,
): { active: Task[]; completed: Task[] } {
  const byId = new Map<string, Task>();

  for (const task of tasks) {
    if (task.scheduledDate === selectedDateIso) {
      byId.set(task.id, task);
    } else if (!task.scheduledDate && task.dueDate === selectedDateIso) {
      byId.set(task.id, task);
    }
  }

  const matched = Array.from(byId.values()).sort(compareTasksChronologically);
  return {
    active: matched.filter((task) => task.status !== 'done'),
    completed: matched.filter((task) => task.status === 'done'),
  };
}

export function getActiveTaskCountForDate(
  tasks: Task[],
  dateIso: ISODateString,
): number {
  let count = 0;
  for (const task of tasks) {
    if (task.status === 'done') {
      continue;
    }
    if (task.scheduledDate === dateIso || task.dueDate === dateIso) {
      count += 1;
    }
  }
  return count;
}

export interface PlannerDeadlineItem {
  id: string;
  kind: 'task' | 'milestone';
  dueDate: ISODateString;
  bucket: 'overdue' | 'due_today' | 'due_soon' | 'future';
  title: string;
  task?: Task;
  milestone?: Milestone;
}

export function getPlannerUpcomingItems(
  tasks: Task[],
  milestones: Milestone[],
  todayIso: ISODateString,
  excludeTaskIds: Set<string> = new Set(),
): PlannerDeadlineItem[] {
  const soonLimit = addDays(todayIso, 3);

  const classifyDate = (
    dueDate: ISODateString,
  ): PlannerDeadlineItem['bucket'] => {
    if (dueDate < todayIso) {
      return 'overdue';
    }
    if (dueDate === todayIso) {
      return 'due_today';
    }
    if (dueDate <= soonLimit) {
      return 'due_soon';
    }
    return 'future';
  };

  const items: PlannerDeadlineItem[] = [];

  for (const task of tasks) {
    if (task.status === 'done' || !task.dueDate || excludeTaskIds.has(task.id)) {
      continue;
    }
    items.push({
      id: `task-${task.id}`,
      kind: 'task',
      dueDate: task.dueDate,
      bucket: classifyDate(task.dueDate),
      title: task.title,
      task,
    });
  }

  for (const milestone of milestones) {
    if (milestone.status === 'completed' || !milestone.dueDate) {
      continue;
    }
    items.push({
      id: `milestone-${milestone.id}`,
      kind: 'milestone',
      dueDate: milestone.dueDate,
      bucket: classifyDate(milestone.dueDate),
      title: milestone.title,
      milestone,
    });
  }

  return items.sort((a, b) => {
    if (a.dueDate !== b.dueDate) {
      return a.dueDate.localeCompare(b.dueDate);
    }
    const timeA = a.task?.dueTime ?? '99:99';
    const timeB = b.task?.dueTime ?? '99:99';
    if (timeA !== timeB) {
      return timeA.localeCompare(timeB);
    }
    if (a.kind !== b.kind) {
      return a.kind === 'task' ? -1 : 1;
    }
    return a.title.localeCompare(b.title);
  });
}

export type TaskPresetFilter =
  | 'all'
  | 'today'
  | 'upcoming'
  | 'overdue'
  | 'completed';

export type TaskSortBy = 'dueDate' | 'priority' | 'createdAt';

export interface TaskFilterState {
  preset: TaskPresetFilter;
  searchQuery: string;
  subjectId: string; // 'all' | 'none' | subjectId
  projectId: string; // 'all' | 'none' | projectId
  status: 'all' | TaskStatus;
  priority: 'all' | TaskPriority;
  category: 'all' | TaskCategory;
  dateFrom: string;
  dateTo: string;
  sortBy: TaskSortBy;
}

export function createDefaultTaskFilterState(): TaskFilterState {
  return {
    preset: 'all',
    searchQuery: '',
    subjectId: 'all',
    projectId: 'all',
    status: 'all',
    priority: 'all',
    category: 'all',
    dateFrom: '',
    dateTo: '',
    sortBy: 'dueDate',
  };
}

export function filterAndSortTasks(
  tasks: Task[],
  filters: TaskFilterState,
  todayIso: ISODateString,
): Task[] {
  const query = filters.searchQuery.trim().toLowerCase();

  const filtered = tasks.filter((task) => {
    if (filters.preset === 'today') {
      if (
        task.status === 'done' ||
        (task.scheduledDate !== todayIso && task.dueDate !== todayIso)
      ) {
        return false;
      }
    } else if (filters.preset === 'upcoming') {
      if (task.status === 'done' || !task.dueDate || task.dueDate < todayIso) {
        return false;
      }
    } else if (filters.preset === 'overdue') {
      if (!isTaskOverdue(task, todayIso)) {
        return false;
      }
    } else if (filters.preset === 'completed') {
      if (task.status !== 'done') {
        return false;
      }
    }

    if (query.length > 0) {
      const matchTitle = task.title.toLowerCase().includes(query);
      const matchDesc = (task.description ?? '').toLowerCase().includes(query);
      if (!matchTitle && !matchDesc) {
        return false;
      }
    }

    if (filters.subjectId === 'none') {
      if (task.subjectId) {
        return false;
      }
    } else if (
      filters.subjectId !== 'all' &&
      task.subjectId !== filters.subjectId
    ) {
      return false;
    }

    if (filters.projectId === 'none') {
      if (task.projectId) {
        return false;
      }
    } else if (
      filters.projectId !== 'all' &&
      task.projectId !== filters.projectId
    ) {
      return false;
    }

    if (filters.status !== 'all' && task.status !== filters.status) {
      return false;
    }

    if (filters.priority !== 'all' && task.priority !== filters.priority) {
      return false;
    }

    if (filters.category !== 'all') {
      if (filters.category === 'report') {
        if (task.category !== 'report' && task.category !== 'assignment') {
          return false;
        }
      } else if (filters.category === 'project') {
        if (task.category !== 'project' && task.category !== 'project_task') {
          return false;
        }
      } else if (task.category !== filters.category) {
        return false;
      }
    }

    if (filters.dateFrom) {
      const refDate = task.dueDate ?? task.scheduledDate;
      if (!refDate || refDate < filters.dateFrom) {
        return false;
      }
    }

    if (filters.dateTo) {
      const refDate = task.dueDate ?? task.scheduledDate;
      if (!refDate || refDate > filters.dateTo) {
        return false;
      }
    }

    return true;
  });

  return filtered.sort((a, b) => {
    if (filters.sortBy === 'priority') {
      const prioDiff =
        getPriorityWeight(b.priority) - getPriorityWeight(a.priority);
      if (prioDiff !== 0) {
        return prioDiff;
      }
      return compareTasksChronologically(a, b);
    }

    if (filters.sortBy === 'createdAt') {
      return b.createdAt.localeCompare(a.createdAt);
    }

    return compareTasksChronologically(a, b);
  });
}
