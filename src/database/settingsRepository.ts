import type { AppSettings, CalendarEra, ThemePreference } from '@/types';
import { createDefaultAppSettings } from './bootstrap';
import { APP_SETTINGS_ID, db, type AcademicPlannerDatabase } from './db';

export interface UpdateAppSettingsInput {
  calendarEra?: CalendarEra;
  themePreference?: ThemePreference;
  notificationsEnabled?: boolean;
  notificationLeadDays?: number;
  lastBackupAt?: string;
}

export async function updateAppSettings(
  updates: UpdateAppSettingsInput,
  database: AcademicPlannerDatabase = db,
): Promise<AppSettings> {
  const nowIso = new Date().toISOString();

  return database.transaction('rw', database.settings, async () => {
    const existing =
      (await database.settings.get(APP_SETTINGS_ID)) ??
      createDefaultAppSettings(nowIso);

    const leadDays =
      updates.notificationLeadDays !== undefined
        ? Math.max(0, Math.min(14, Math.round(updates.notificationLeadDays)))
        : existing.notificationLeadDays ?? 1;

    const updated: AppSettings = {
      ...existing,
      calendarEra: updates.calendarEra ?? existing.calendarEra,
      themePreference:
        updates.themePreference ?? existing.themePreference ?? 'warm-light',
      notificationsEnabled:
        updates.notificationsEnabled ??
        existing.notificationsEnabled ??
        false,
      notificationLeadDays: leadDays,
      lastBackupAt: updates.lastBackupAt ?? existing.lastBackupAt,
      updatedAt: nowIso,
    };

    await database.settings.put(updated);
    return updated;
  });
}
