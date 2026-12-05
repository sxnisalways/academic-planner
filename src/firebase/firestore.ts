import {
  collection,
  doc,
  getDocs,
  getFirestore,
  setDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import {
  MIGRATION_BATCH_SIZE,
  sanitizeRecordForFirestore,
  type MigrationRemoteStore,
  type MigrationRunMetadata,
  type MigrationTableName,
  type MigrationWriteOperation,
} from '@/migration';
import { getFirebaseApp } from './config';

let cachedFirestore: Firestore | null = null;

function createFirestoreError(code: string, message: string): Error & { code: string } {
  return Object.assign(new Error(message), { code });
}

function assertValidUid(uid: string): void {
  if (!uid || !uid.trim() || uid.includes('/')) {
    throw createFirestoreError('auth/unauthenticated', 'Invalid authenticated user UID.');
  }
}

export function getFirebaseFirestore(): Firestore | null {
  const app = getFirebaseApp();
  if (!app) {
    return null;
  }

  if (cachedFirestore && cachedFirestore.app === app) {
    return cachedFirestore;
  }

  cachedFirestore = getFirestore(app);
  return cachedFirestore;
}

export function createFirestoreMigrationStore(
  firestoreInstance?: Firestore | null,
): MigrationRemoteStore {
  const requireFirestore = (): Firestore => {
    const fs =
      firestoreInstance !== undefined ? firestoreInstance : getFirebaseFirestore();
    if (!fs) {
      throw createFirestoreError(
        'firestore/unconfigured',
        'Firebase Firestore is not configured.',
      );
    }
    return fs;
  };

  return {
    async fetchCollection(
      uid: string,
      table: MigrationTableName,
    ): Promise<Map<string, Record<string, unknown>>> {
      assertValidUid(uid);
      const fs = requireFirestore();
      const snapshot = await getDocs(collection(fs, 'users', uid, table));
      const docs = new Map<string, Record<string, unknown>>();
      snapshot.forEach((docSnap) => {
        docs.set(docSnap.id, docSnap.data() as Record<string, unknown>);
      });
      return docs;
    },

    async commitBatch(
      uid: string,
      operations: MigrationWriteOperation[],
    ): Promise<void> {
      assertValidUid(uid);
      if (operations.length === 0) {
        return;
      }
      if (operations.length > MIGRATION_BATCH_SIZE) {
        throw createFirestoreError(
          'firestore/batch-limit-exceeded',
          `Batch operation count (${operations.length}) exceeds safe limit (${MIGRATION_BATCH_SIZE}).`,
        );
      }

      const fs = requireFirestore();
      const batch = writeBatch(fs);
      for (const op of operations) {
        const targetRef = doc(fs, 'users', uid, op.table, op.id);
        batch.set(targetRef, sanitizeRecordForFirestore(op.data));
      }
      await batch.commit();
    },

    async saveMigrationRun(
      uid: string,
      run: MigrationRunMetadata,
    ): Promise<void> {
      assertValidUid(uid);
      const fs = requireFirestore();
      const targetRef = doc(fs, 'users', uid, 'migrationRuns', run.migrationId);
      await setDoc(
        targetRef,
        sanitizeRecordForFirestore(run as unknown as Record<string, unknown>),
      );
    },

    async listMigrationRuns(uid: string): Promise<MigrationRunMetadata[]> {
      assertValidUid(uid);
      const fs = requireFirestore();
      const snapshot = await getDocs(collection(fs, 'users', uid, 'migrationRuns'));
      const runs: MigrationRunMetadata[] = [];
      snapshot.forEach((docSnap) => {
        runs.push(docSnap.data() as MigrationRunMetadata);
      });
      runs.sort((a, b) => {
        const aTime = a.updatedAt || a.startedAt || '';
        const bTime = b.updatedAt || b.startedAt || '';
        return bTime.localeCompare(aTime);
      });
      return runs;
    },
  };
}

export function resetFirestoreCacheForTests(): void {
  cachedFirestore = null;
}
