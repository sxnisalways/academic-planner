import type { Transaction } from 'dexie';
import type { AcademicPlannerDatabase } from '@/database';
import { MIGRATION_TABLES, type MigrationTableName } from '@/migration';

export interface LocalMutationEvent {
  table: MigrationTableName;
  recordId: string;
  action: 'upsert' | 'delete';
}

const remoteSyncTransactions = new WeakSet<object>();

export function markRemoteSyncTransaction(tx: Transaction): void {
  remoteSyncTransactions.add(tx);
}

export function attachLocalMutationHooks(
  database: AcademicPlannerDatabase,
  onCommittedMutations: (events: LocalMutationEvent[]) => void,
): () => void {
  const pendingByTx = new WeakMap<object, Map<string, LocalMutationEvent>>();

  const queueMutation = (
    tx: Transaction,
    table: MigrationTableName,
    recordId: string | null,
    action: 'upsert' | 'delete',
  ): void => {
    if (!recordId || remoteSyncTransactions.has(tx)) {
      return;
    }

    let map = pendingByTx.get(tx);
    if (!map) {
      map = new Map<string, LocalMutationEvent>();
      pendingByTx.set(tx, map);

      tx.on('complete', () => {
        const committed = pendingByTx.get(tx);
        pendingByTx.delete(tx);
        if (committed && committed.size > 0) {
          onCommittedMutations(Array.from(committed.values()));
        }
      });
    }

    map.set(`${table}:${recordId}`, {
      table,
      recordId,
      action,
    });
  };

  const unsubscribers: Array<() => void> = [];

  for (const table of MIGRATION_TABLES) {
    const tableRef = database.table<Record<string, unknown>, string>(table);

    const onCreating = (
      primKey: string,
      obj: Record<string, unknown>,
      tx: Transaction,
    ): undefined => {
      const id =
        typeof primKey === 'string' && primKey
          ? primKey
          : typeof obj?.id === 'string'
            ? obj.id
            : null;
      queueMutation(tx, table, id, 'upsert');
      return undefined;
    };

    const onUpdating = (
      _modifications: unknown,
      primKey: string,
      obj: Record<string, unknown>,
      tx: Transaction,
    ): undefined => {
      const id =
        typeof primKey === 'string' && primKey
          ? primKey
          : typeof obj?.id === 'string'
            ? obj.id
            : null;
      queueMutation(tx, table, id, 'upsert');
      return undefined;
    };

    const onDeleting = (
      primKey: string,
      obj: Record<string, unknown>,
      tx: Transaction,
    ): undefined => {
      const id =
        typeof primKey === 'string' && primKey
          ? primKey
          : typeof obj?.id === 'string'
            ? obj.id
            : null;
      queueMutation(tx, table, id, 'delete');
      return undefined;
    };

    tableRef.hook('creating', onCreating);
    tableRef.hook('updating', onUpdating);
    tableRef.hook('deleting', onDeleting);

    unsubscribers.push(() => {
      tableRef.hook('creating').unsubscribe(onCreating);
      tableRef.hook('updating').unsubscribe(onUpdating);
      tableRef.hook('deleting').unsubscribe(onDeleting);
    });
  }

  return () => {
    for (const unsub of unsubscribers) {
      unsub();
    }
  };
}
