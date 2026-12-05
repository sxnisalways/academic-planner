export type ISODateString = string; // YYYY-MM-DD interpreted in Asia/Bangkok
export type ISOTimestamp = string; // ISO-8601 UTC timestamp

export type CalendarEra = 'BE' | 'CE';
export type WeekdayNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7; // 1 = Monday .. 7 = Sunday

export type PastelColorKey =
  | 'sage'
  | 'sky'
  | 'lavender'
  | 'peach'
  | 'butter'
  | 'rose'
  | 'stone';

export type TaskCategory =
  | 'homework'
  | 'report'
  | 'exam'
  | 'lab'
  | 'class_activity'
  | 'project'
  | 'reading'
  | 'other'
  | 'assignment'
  | 'project_task';

export type TaskStatus = 'todo' | 'in_progress' | 'waiting' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high';
export type ProjectStatus = 'planning' | 'active' | 'on_hold' | 'completed';
export type MilestoneStatus = 'pending' | 'in_progress' | 'completed';
export type ThemePreference = 'warm-light' | 'soft-neutral';

export interface TaskLink {
  label?: string;
  url: string;
}

export interface Semester {
  id: string;
  name: string;
  academicYear: number;
  term: string;
  startDate?: ISODateString;
  endDate?: ISODateString;
  isCurrent: boolean;
  isArchived: boolean;
  createdAt: ISOTimestamp;
  updatedAt: ISOTimestamp;
}

export interface Subject {
  id: string;
  code?: string;
  name: string;
  instructor?: string;
  credits?: number;
  /** References Semester.id in the semesters table */
  semesterId?: string;
  /** @deprecated Legacy free-text semester label preserved for v1 compatibility */
  semester?: string;
  color: PastelColorKey;
  notes?: string;
  isArchived: boolean;
  createdAt: ISOTimestamp;
  updatedAt: ISOTimestamp;
}

export interface Project {
  id: string;
  title: string;
  description?: string;
  subjectId?: string;
  semesterId?: string;
  status: ProjectStatus;
  priority: TaskPriority;
  startDate?: ISODateString;
  dueDate?: ISODateString;
  color?: PastelColorKey;
  isArchived: boolean;
  createdAt: ISOTimestamp;
  updatedAt: ISOTimestamp;
}

export interface Milestone {
  id: string;
  projectId: string;
  title: string;
  description?: string;
  dueDate?: ISODateString;
  status: MilestoneStatus;
  orderIndex: number;
  completedAt?: ISOTimestamp;
  createdAt: ISOTimestamp;
  updatedAt: ISOTimestamp;
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  category: TaskCategory;
  status: TaskStatus;
  priority: TaskPriority;
  subjectId?: string;
  projectId?: string;
  milestoneId?: string;
  /** Actual submission deadline date (YYYY-MM-DD in Asia/Bangkok) */
  dueDate?: ISODateString;
  /** Optional deadline time (HH:mm in Asia/Bangkok) */
  dueTime?: string;
  /** Planned date the user intends to work on the task (YYYY-MM-DD in Asia/Bangkok) */
  scheduledDate?: ISODateString;
  estimatedMinutes?: number;
  links?: TaskLink[];
  orderIndex: number;
  completedAt?: ISOTimestamp;
  createdAt: ISOTimestamp;
  updatedAt: ISOTimestamp;
}

export interface Subtask {
  id: string;
  taskId: string;
  title: string;
  isCompleted: boolean;
  orderIndex: number;
  completedAt?: ISOTimestamp;
  createdAt: ISOTimestamp;
  updatedAt: ISOTimestamp;
}

export interface AppSettings {
  id: 'app-settings';
  locale: 'th-TH';
  calendarEra: CalendarEra;
  weekStartsOn: 1;
  timezone: 'Asia/Bangkok';
  schemaVersion: number;
  themePreference?: ThemePreference;
  notificationsEnabled?: boolean;
  notificationLeadDays?: number;
  lastBackupAt?: ISOTimestamp;
  createdAt: ISOTimestamp;
  updatedAt: ISOTimestamp;
}
