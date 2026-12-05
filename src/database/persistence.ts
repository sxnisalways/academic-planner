import type { StoragePersistenceState } from '@/types';

export async function ensurePersistentStorage(): Promise<StoragePersistenceState> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.storage ||
    typeof navigator.storage.persisted !== 'function'
  ) {
    return 'unsupported';
  }

  try {
    const alreadyPersisted = await navigator.storage.persisted();
    if (alreadyPersisted) {
      return 'granted';
    }

    if (typeof navigator.storage.persist !== 'function') {
      return 'not-granted';
    }

    const granted = await navigator.storage.persist();
    return granted ? 'granted' : 'not-granted';
  } catch {
    return 'unsupported';
  }
}
