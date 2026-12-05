import { useLiveQuery } from 'dexie-react-hooks';
import {
  getDatabaseStoreCounts,
  getTasksForDate,
  getTasksInDateRange,
  getUpcomingDeadlines,
} from '@/database';
import type {
  DatabaseStoreCounts,
  ISODateString,
  Milestone,
  Task,
} from '@/types';

export interface DatabaseOverviewData {
  counts: DatabaseStoreCounts;
  todayTasks: Task[];
  weekTasks: Task[];
  upcomingDeadlines: {
    tasks: Task[];
    milestones: Milestone[];
  };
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

export function useDatabaseOverview(params: {
  todayIso: ISODateString;
  weekStart: ISODateString;
  weekEnd: ISODateString;
}): DatabaseOverviewData {
  const { todayIso, weekStart, weekEnd } = params;

  const result = useLiveQuery(async () => {
    const [counts, todayTasks, weekTasks, upcomingDeadlines] =
      await Promise.all([
        getDatabaseStoreCounts(),
        getTasksForDate(todayIso),
        getTasksInDateRange(weekStart, weekEnd),
        getUpcomingDeadlines(todayIso, 8),
      ]);

    return {
      counts,
      todayTasks,
      weekTasks,
      upcomingDeadlines,
    };
  }, [todayIso, weekStart, weekEnd]);

  if (!result) {
    return {
      counts: EMPTY_COUNTS,
      todayTasks: [],
      weekTasks: [],
      upcomingDeadlines: { tasks: [], milestones: [] },
      isLoading: true,
    };
  }

  return {
    ...result,
    isLoading: false,
  };
}
