import type { ISODateString, Milestone, Task } from '@/types';
import { addDays, getISOWeekday, toISODate } from './date';
import { compareTasksChronologically } from './tasks';

export interface CalendarDayCell {
  isoDate: ISODateString;
  dayOfMonth: number;
  month: number;
  year: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
}

export function shiftMonth(
  year: number,
  month: number,
  deltaMonths: number,
): { year: number; month: number } {
  const d = new Date(Date.UTC(year, month - 1 + deltaMonths, 1));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
  };
}

/**
 * Generates a Monday-first calendar grid (35 or 42 cells) for the given month.
 */
export function getMonthCalendarGrid(
  year: number,
  month: number,
  todayIso: ISODateString,
): CalendarDayCell[] {
  const firstDayIso = toISODate(year, month, 1);
  const firstWeekday = getISOWeekday(firstDayIso); // 1 = Mon .. 7 = Sun
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const leadingEmpty = firstWeekday - 1;
  const totalCells = leadingEmpty + daysInMonth > 35 ? 42 : 35;
  const gridStartIso = addDays(firstDayIso, -leadingEmpty);

  return Array.from({ length: totalCells }, (_, index) => {
    const isoDate = addDays(gridStartIso, index);
    const utcDate = new Date(`${isoDate}T00:00:00Z`);
    const cellYear = utcDate.getUTCFullYear();
    const cellMonth = utcDate.getUTCMonth() + 1;
    const cellDay = utcDate.getUTCDate();
    const weekday = getISOWeekday(isoDate);

    return {
      isoDate,
      dayOfMonth: cellDay,
      month: cellMonth,
      year: cellYear,
      isCurrentMonth: cellYear === year && cellMonth === month,
      isToday: isoDate === todayIso,
      isWeekend: weekday >= 6,
    };
  });
}

export interface CalendarDayEntryTask {
  task: Task;
  kind: 'scheduled' | 'deadline' | 'both';
}

export interface CalendarDayEntries {
  scheduledTasks: Task[];
  deadlineTasks: Task[];
  bothDateTasks: Task[];
  uniqueTasks: CalendarDayEntryTask[];
  milestones: Milestone[];
}

export function createCalendarTaskPreset(
  dateIso: ISODateString,
  target: 'scheduled' | 'due' = 'scheduled',
): { scheduledDate?: ISODateString; dueDate?: ISODateString } {
  if (target === 'due') {
    return { dueDate: dateIso };
  }
  return { scheduledDate: dateIso };
}

export function getCalendarDayEntries(
  isoDate: ISODateString,
  tasks: Task[],
  milestones: Milestone[],
): CalendarDayEntries {
  const scheduledTasks: Task[] = [];
  const deadlineTasks: Task[] = [];
  const bothDateTasks: Task[] = [];
  const uniqueTasks: CalendarDayEntryTask[] = [];

  const sortedTasks = [...tasks].sort(compareTasksChronologically);

  for (const task of sortedTasks) {
    const isScheduled = task.scheduledDate === isoDate;
    const isDeadline = task.dueDate === isoDate;

    if (isScheduled && isDeadline) {
      bothDateTasks.push(task);
      uniqueTasks.push({ task, kind: 'both' });
    } else if (isScheduled) {
      scheduledTasks.push(task);
      uniqueTasks.push({ task, kind: 'scheduled' });
    } else if (isDeadline) {
      deadlineTasks.push(task);
      uniqueTasks.push({ task, kind: 'deadline' });
    }
  }

  const dayMilestones = milestones
    .filter((milestone) => milestone.dueDate === isoDate)
    .sort((a, b) => a.orderIndex - b.orderIndex);

  return {
    scheduledTasks,
    deadlineTasks,
    bothDateTasks,
    uniqueTasks,
    milestones: dayMilestones,
  };
}
