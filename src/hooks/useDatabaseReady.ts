import { useEffect, useState } from 'react';
import {
  bootstrapDatabase,
  DATABASE_NAME,
  DATABASE_SCHEMA_VERSION,
  ensurePersistentStorage,
} from '@/database';
import type { DatabaseStatus } from '@/types';

export function useDatabaseReady(): DatabaseStatus {
  const [status, setStatus] = useState<DatabaseStatus>({
    state: 'initializing',
    persistence: 'unsupported',
    dbName: DATABASE_NAME,
    schemaVersion: DATABASE_SCHEMA_VERSION,
  });

  useEffect(() => {
    let cancelled = false;

    async function initialize() {
      try {
        await bootstrapDatabase();
        const persistence = await ensurePersistentStorage();

        if (!cancelled) {
          setStatus({
            state: 'ready',
            persistence,
            dbName: DATABASE_NAME,
            schemaVersion: DATABASE_SCHEMA_VERSION,
          });
        }
      } catch (err) {
        if (!cancelled) {
          setStatus({
            state: 'error',
            error:
              err instanceof Error
                ? err.message
                : 'ไม่สามารถเชื่อมต่อฐานข้อมูล IndexedDB ได้',
            persistence: 'unsupported',
            dbName: DATABASE_NAME,
            schemaVersion: DATABASE_SCHEMA_VERSION,
          });
        }
      }
    }

    void initialize();

    return () => {
      cancelled = true;
    };
  }, []);

  return status;
}
