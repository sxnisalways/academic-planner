export type AppRouteId =
  | 'planner'
  | 'calendar'
  | 'subjects'
  | 'projects'
  | 'tasks'
  | 'settings';

export interface NavItem {
  id: AppRouteId;
  path: string;
  label: string;
  shortLabel: string;
  description: string;
  showInMobileTabs: boolean;
}
