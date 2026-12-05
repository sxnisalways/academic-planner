import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  MIGRATION_BATCH_SIZE,
  MIGRATION_TABLES,
  sanitizeRecordForFirestore,
  type MigrationTableName,
} from '@/migration';
import type {
  SyncRemoteAdapter,
  SyncRemoteCollections,
  SyncRemoteWriteOperation,
} from '@/sync/types';
import { getFirebaseFirestore } from './firestore';

function createSyncFirestoreError(
  code: string,
  message: string,
): Error & { code: string } {
  return Object.assign(new Error(message), { code });
}

function assertValidUid(uid: string): void {
  if (!uid || !uid.trim() || uid.includes('/')) {
    throw createSyncFirestoreError(
      'auth/unauthenticated',
      'Invalid authenticated user UID.',
    );
  }
}

export function createFirestoreSyncAdapter(
  firestoreInstance?: Firestore | null,
): SyncRemoteAdapter {
  const requireFirestore = (): Firestore => {
    const fs =
      firestoreInstance !== undefined ? firestoreInstance : getFirebaseFirestore();
    if (!fs) {
      throw createSyncFirestoreError(
        'firestore/unconfigured',
        'Firebase Firestore is not configured.',
      );
    }
    return fs;
  };

  return {
    async fetchAllCollections(uid: string): Promise<SyncRemoteCollections> {
      assertValidUid(uid);
      const fs = requireFirestore();

      const entries = await Promise.all(
        MIGRATION_TABLES.map(async (table) => {
          const snapshot = await getDocs(collection(fs, 'users', uid, table));
          const map = new Map<string, Record<string, unknown>>();
          snapshot.forEach((docSnap) => {
            map.set(docSnap.id, docSnap.data() as Record<string, unknown>);
          });
          return [table, map] as const;
        }),
      );

      const collections = {} as SyncRemoteCollections;
      for (const [table, map] of entries) {
        collections[table] = map;
      }
      return collections;
    },

    async commitWrites(
      uid: string,
      operations: SyncRemoteWriteOperation[],
    ): Promise<void> {
      assertValidUid(uid);
      if (operations.length === 0) {
        return;
      }

      const fs = requireFirestore();
      for (let i = 0; i < operations.length; i += MIGRATION_BATCH_SIZE) {
        const chunk = operations.slice(i, i + MIGRATION_BATCH_SIZE);
        const batch = writeBatch(fs);
        for (const op of chunk) {
          const targetRef = doc(fs, 'users', uid, op.table, op.id);
          batch.set(targetRef, sanitizeRecordForFirestore(op.data));
        }
        await batch.commit();
      }
    },

    subscribeAllCollections(
      uid: string,
      onRemoteChange: (table: MigrationTableName) => void,
      onError: (error: unknown) => void,
    ): () => void {
      assertValidUid(uid);
      const fs = requireFirestore();
      const unsubscribers: Unsubscribe[] = [];

      for (const table of MIGRATION_TABLES) {
        let initialEmissionSkipped = false;
        const unsubscribe = onSnapshot(
          collection(fs, 'users', uid, table),
          (snapshot) => {
            if (!initialEmissionSkipped) {
              initialEmissionSkipped = true;
              return;
            }
            if (snapshot.metadata.hasPendingWrites) {
              return;
            }
            onRemoteChange(table);
          },
          (error) => {
            onError(error);
          },
        );
        unsubscribers.push(unsubscribe);
      }

      return () => {
        for (const unsub of unsubscribers) {
          unsub();
        }
      };
    },
  };
}
