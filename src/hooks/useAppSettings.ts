import { useLiveQuery } from 'dexie-react-hooks';
import { getAppSettings } from '@/database';
import type { AppSettings } from '@/types';

export function useAppSettings(): {
  settings: AppSettings | undefined;
  isLoading: boolean;
} {
  const settings = useLiveQuery(() => getAppSettings(), []);
  return {
    settings,
    isLoading: settings === undefined,
  };
}
