import type { AppSettings } from '@/types';
import { DEFAULT_LOCALE, DEFAULT_TIMEZONE, WEEK_STARTS_ON } from '@/utils';
import {
  APP_SETTINGS_ID,
  DATABASE_SCHEMA_VERSION,
  db,
  type AcademicPlannerDatabase,
} from './db';

export function createDefaultAppSettings(
  nowIso: string = new Date().toISOString(),
): AppSettings {
  return {
    id: APP_SETTINGS_ID,
    locale: DEFAULT_LOCALE,
    calendarEra: 'BE',
    weekStartsOn: WEEK_STARTS_ON,
    timezone: DEFAULT_TIMEZONE,
    schemaVersion: DATABASE_SCHEMA_VERSION,
    themePreference: 'warm-light',
    notificationsEnabled: false,
    notificationLeadDays: 1,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

let inFlightDefaultBootstrap: Promise<AppSettings> | null = null;

async function runBootstrap(
  database: AcademicPlannerDatabase,
): Promise<AppSettings> {
  if (!database.isOpen()) {
    await database.open();
  }

  return database.transaction('rw', database.settings, async () => {
    const existing = await database.settings.get(APP_SETTINGS_ID);
    if (existing) {
      if (
        existing.schemaVersion !== DATABASE_SCHEMA_VERSION ||
        existing.themePreference === undefined ||
        existing.notificationsEnabled === undefined ||
        existing.notificationLeadDays === undefined
      ) {
        const synced: AppSettings = {
          ...existing,
          schemaVersion: DATABASE_SCHEMA_VERSION,
          themePreference: existing.themePreference ?? 'warm-light',
          notificationsEnabled: existing.notificationsEnabled ?? false,
          notificationLeadDays: existing.notificationLeadDays ?? 1,
        };
        await database.settings.put(synced);
        return synced;
      }
      return existing;
    }

    const defaults = createDefaultAppSettings();
    await database.settings.put(defaults);
    return defaults;
  });
}

export async function bootstrapDatabase(
  database: AcademicPlannerDatabase = db,
): Promise<AppSettings> {
  if (database === db) {
    if (!inFlightDefaultBootstrap) {
      inFlightDefaultBootstrap = runBootstrap(database).finally(() => {
        inFlightDefaultBootstrap = null;
      });
    }
    return inFlightDefaultBootstrap;
  }

  return runBootstrap(database);
}
