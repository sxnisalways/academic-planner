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
  | 'assignment'
  | 'exam'
  | 'reading'
  | 'project_task'
  | 'other';

export type TaskStatus = 'todo' | 'in_progress' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high';
export type ProjectStatus = 'planning' | 'active' | 'on_hold' | 'completed';
export type MilestoneStatus = 'pending' | 'in_progress' | 'completed';

export interface Subject {
  id: string;
  code: string;
  name: string;
  instructor?: string;
  credits?: number;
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
  dueDate?: ISODateString;
  dueTime?: string; // HH:mm
  scheduledDate?: ISODateString;
  estimatedMinutes?: number;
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
  lastBackupAt?: ISOTimestamp;
  createdAt: ISOTimestamp;
  updatedAt: ISOTimestamp;
}
