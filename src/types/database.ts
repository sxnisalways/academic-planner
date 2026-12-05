export type StoragePersistenceState = 'granted' | 'not-granted' | 'unsupported';

export interface DatabaseStoreCounts {
  semesters: number;
  subjects: number;
  projects: number;
  milestones: number;
  tasks: number;
  subtasks: number;
  settings: number;
}

export interface DatabaseStatus {
  state: 'initializing' | 'ready' | 'error';
  error?: string;
  persistence: StoragePersistenceState;
  dbName: string;
  schemaVersion: number;
}
