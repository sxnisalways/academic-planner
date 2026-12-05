import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  Download,
  Globe2,
  HardDrive,
  Palette,
  Smartphone,
  Upload,
} from 'lucide-react';
import {
  exportDatabaseToBackup,
  importBackupIntoDatabase,
  setCurrentSemester,
  updateAppSettings,
  validateBackupPayload,
  type BackupValidationResult,
} from '@/database';
import type { AcademicDataState } from '@/hooks';
import type {
  CalendarEra,
  DatabaseStatus,
  StoragePersistenceState,
  ThemePreference,
} from '@/types';
import {
  cn,
  formatThaiDate,
  getNotificationPermission,
  getPwaReadinessSummary,
  getTodayInBangkok,
  notifyUpcomingDeadlinesIfAllowed,
  requestNotificationPermission,
  type LocalNotificationPermission,
  type PwaReadinessSummary,
} from '@/utils';
import { PageHeader } from '@/components/layout';
import {
  AccountAuthCard,
  CloudSyncCard,
  DataMigrationCard,
} from '@/components/settings';
import { Badge, ConfirmDialog, SurfaceCard } from '@/components/ui';

export interface SettingsPageProps {
  dbStatus: DatabaseStatus;
  data: AcademicDataState;
}

function getPersistenceLabel(persistence: StoragePersistenceState): string {
  switch (persistence) {
    case 'granted':
      return 'พื้นที่จัดเก็บถาวร';
    case 'not-granted':
      return 'จัดเก็บมาตรฐาน';
    case 'unsupported':
      return 'ตามนโยบายเบราว์เซอร์';
  }
}

function getPermissionLabel(perm: LocalNotificationPermission): string {
  switch (perm) {
    case 'granted':
      return 'อนุญาตแล้ว';
    case 'denied':
      return 'ถูกปิดกั้นโดยเบราว์เซอร์';
    case 'default':
      return 'ยังไม่ได้ขออนุญาต';
    case 'unsupported':
      return 'เบราว์เซอร์ไม่รองรับ';
  }
}

export function SettingsPage({ dbStatus, data }: SettingsPageProps) {
  const { settings, counts, activeSemesters, currentSemester, tasks } = data;
  const era = settings?.calendarEra ?? 'BE';
  const theme = settings?.themePreference ?? 'warm-light';
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [pwaSummary, setPwaSummary] = useState<PwaReadinessSummary | null>(
    null,
  );
  const [notifPermission, setNotifPermission] =
    useState<LocalNotificationPermission>(() => getNotificationPermission());
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [importFileName, setImportFileName] = useState<string | null>(null);
  const [importRawPayload, setImportRawPayload] = useState<unknown>(null);
  const [importValidation, setImportValidation] =
    useState<BackupValidationResult | null>(null);
  const [importStrategy, setImportStrategy] = useState<'replace' | 'merge'>(
    'replace',
  );
  const [confirmImportOpen, setConfirmImportOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void getPwaReadinessSummary().then((summary) => {
      if (active) {
        setPwaSummary(summary);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleToggleNotifications = async () => {
    setStatusMessage(null);
    if (settings?.notificationsEnabled) {
      await updateAppSettings({ notificationsEnabled: false });
      setStatusMessage({
        type: 'success',
        text: 'ปิดการแจ้งเตือนแล้ว',
      });
      return;
    }

    const perm = await requestNotificationPermission();
    setNotifPermission(perm);

    if (perm === 'unsupported') {
      setStatusMessage({
        type: 'error',
        text: 'เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือน',
      });
      return;
    }

    if (perm !== 'granted') {
      await updateAppSettings({ notificationsEnabled: false });
      setStatusMessage({
        type: 'error',
        text: 'กรุณาอนุญาตการแจ้งเตือนในการตั้งค่าเบราว์เซอร์',
      });
      return;
    }

    await updateAppSettings({ notificationsEnabled: true });
    setStatusMessage({
      type: 'success',
      text: 'เปิดใช้งานการแจ้งเตือนแล้ว',
    });
  };

  const handleExportJson = async () => {
    setStatusMessage(null);
    try {
      const { backup, filename } = await exportDatabaseToBackup();
      const jsonText = JSON.stringify(backup, null, 2);
      const blob = new Blob([jsonText], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);

      setStatusMessage({
        type: 'success',
        text: `ส่งออกไฟล์ "${filename}" สำเร็จ`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'ไม่สามารถส่งออกไฟล์สำรองข้อมูลได้',
      });
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    setStatusMessage(null);
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setImportFileName(file.name);
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const validation = validateBackupPayload(parsed);
      setImportRawPayload(parsed);
      setImportValidation(validation);
    } catch {
      setImportRawPayload(null);
      setImportValidation({
        valid: false,
        errors: ['ไฟล์นี้ไม่ใช่ JSON ที่ถูกต้อง กรุณาตรวจสอบไฟล์สำรองข้อมูล'],
      });
    } finally {
      event.target.value = '';
    }
  };

  const handleConfirmImport = async () => {
    if (!importRawPayload || !importValidation?.valid) {
      return;
    }
    const restoredCounts = await importBackupIntoDatabase(
      importRawPayload,
      importStrategy,
    );
    setImportValidation(null);
    setImportRawPayload(null);
    setImportFileName(null);
    setStatusMessage({
      type: 'success',
      text: `นำเข้าข้อมูลสำเร็จ (${restoredCounts.subjects} รายวิชา, ${restoredCounts.projects} โปรเจกต์, ${restoredCounts.tasks} งาน)`,
    });
  };

  const storeEntries: Array<{ key: string; label: string; count: number }> = [
    { key: 'semesters', label: 'ภาคการศึกษา', count: counts.semesters },
    { key: 'subjects', label: 'รายวิชา', count: counts.subjects },
    { key: 'projects', label: 'โปรเจกต์', count: counts.projects },
    { key: 'milestones', label: 'ไมล์สโตน', count: counts.milestones },
    { key: 'tasks', label: 'งาน', count: counts.tasks },
    { key: 'subtasks', label: 'งานย่อย', count: counts.subtasks },
    { key: 'settings', label: 'การตั้งค่า', count: counts.settings },
  ];

  const lastBackupDisplay = settings?.lastBackupAt
    ? formatThaiDate(settings.lastBackupAt.slice(0, 10), { style: 'medium', era })
    : null;

  return (
    <div>
      <PageHeader title="ตั้งค่า" />

      {statusMessage ? (
        <div
          role="status"
          className={cn(
            'mb-6 flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium',
            statusMessage.type === 'success'
              ? 'border-accent/25 bg-accent-soft text-accent'
              : 'border-rose-200 bg-rose-50 text-rose-700',
          )}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      ) : null}

      <div className="space-y-6">
        <AccountAuthCard />
        <CloudSyncCard era={era} />

        {/* General Preferences Card */}
        <SurfaceCard padding="lg" aria-labelledby="locale-settings-heading">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <Globe2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2
              id="locale-settings-heading"
              className="text-base font-semibold text-ink-primary"
            >
              ทั่วไป
            </h2>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label
                htmlFor="settings-current-semester"
                className="block text-xs font-medium text-ink-secondary"
              >
                ภาคการศึกษาปัจจุบัน
              </label>
              <select
                id="settings-current-semester"
                value={currentSemester?.id ?? ''}
                disabled={activeSemesters.length === 0}
                onChange={(e) => {
                  if (e.target.value) {
                    void setCurrentSemester(e.target.value);
                  }
                }}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink-primary disabled:opacity-60"
              >
                {activeSemesters.length === 0 ? (
                  <option value="">ยังไม่มีภาคการศึกษาที่ใช้งาน</option>
                ) : (
                  <>
                    {!currentSemester ? (
                      <option value="">เลือกภาคการศึกษาปัจจุบัน</option>
                    ) : null}
                    {activeSemesters.map((sem) => (
                      <option key={sem.id} value={sem.id}>
                        {sem.name} (ปี {sem.academicYear})
                      </option>
                    ))}
                  </>
                )}
              </select>
            </div>

            <div>
              <span className="block text-xs font-medium text-ink-secondary">
                ปีปฏิทิน
              </span>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {(
                  [
                    { value: 'BE', label: 'พ.ศ.' },
                    { value: 'CE', label: 'ค.ศ.' },
                  ] as Array<{ value: CalendarEra; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={era === opt.value}
                    onClick={() =>
                      void updateAppSettings({ calendarEra: opt.value })
                    }
                    className={cn(
                      'min-h-[44px] rounded-xl border px-3 text-xs font-medium transition-colors sm:text-sm',
                      era === opt.value
                        ? 'border-accent bg-accent-soft text-accent'
                        : 'border-border-subtle bg-surface-subtle/60 text-ink-secondary hover:bg-surface-muted',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
                <Palette className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                ธีม
              </span>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {(
                  [
                    { value: 'warm-light', label: 'ครีมอบอุ่น' },
                    { value: 'soft-neutral', label: 'เทาอ่อน' },
                  ] as Array<{ value: ThemePreference; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={theme === opt.value}
                    onClick={() =>
                      void updateAppSettings({ themePreference: opt.value })
                    }
                    className={cn(
                      'min-h-[44px] rounded-xl border px-3 text-xs font-medium transition-colors sm:text-sm',
                      theme === opt.value
                        ? 'border-accent bg-accent-soft text-accent'
                        : 'border-border-subtle bg-surface-subtle/60 text-ink-secondary hover:bg-surface-muted',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </SurfaceCard>

        {/* Notifications Card */}
        <SurfaceCard padding="lg" aria-labelledby="notifications-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <Bell className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2
                  id="notifications-heading"
                  className="text-base font-semibold text-ink-primary"
                >
                  การแจ้งเตือน
                </h2>
                {notifPermission === 'denied' || notifPermission === 'unsupported' ? (
                  <p className="text-xs text-rose-700">
                    {getPermissionLabel(notifPermission)}
                  </p>
                ) : null}
              </div>
            </div>
            <Badge
              tone={
                settings?.notificationsEnabled && notifPermission === 'granted'
                  ? 'accent'
                  : 'neutral'
              }
            >
              {settings?.notificationsEnabled ? 'เปิดอยู่' : 'ปิดอยู่'}
            </Badge>
          </div>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={notifPermission === 'unsupported'}
                onClick={() => void handleToggleNotifications()}
                className={cn(
                  'inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-medium transition-colors disabled:opacity-50',
                  settings?.notificationsEnabled
                    ? 'border border-border bg-surface text-ink-primary hover:bg-surface-subtle'
                    : 'bg-accent text-white hover:bg-accent-hover',
                )}
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                <span>
                  {settings?.notificationsEnabled
                    ? 'ปิดการแจ้งเตือน'
                    : 'เปิดการแจ้งเตือน'}
                </span>
              </button>

              {settings?.notificationsEnabled && notifPermission === 'granted' ? (
                <button
                  type="button"
                  onClick={() => {
                    const res = notifyUpcomingDeadlinesIfAllowed({
                      tasks,
                      todayIso: getTodayInBangkok(),
                      leadDays: settings.notificationLeadDays ?? 1,
                      forceTest: true,
                    });
                    setStatusMessage({
                      type: res.sent ? 'success' : 'error',
                      text: res.sent
                        ? 'ส่งการแจ้งเตือนทดสอบแล้ว'
                        : res.reason ?? 'ไม่สามารถส่งการแจ้งเตือนได้',
                    });
                  }}
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-border-subtle bg-surface-subtle px-4 text-xs font-medium text-ink-secondary hover:bg-surface-muted hover:text-ink-primary"
                >
                  ทดสอบ
                </button>
              ) : null}
            </div>

            <div className="sm:w-52">
              <label
                htmlFor="settings-lead-days"
                className="block text-xs font-medium text-ink-secondary"
              >
                แจ้งเตือนล่วงหน้า
              </label>
              <select
                id="settings-lead-days"
                value={settings?.notificationLeadDays ?? 1}
                onChange={(e) =>
                  void updateAppSettings({
                    notificationLeadDays: Number(e.target.value),
                  })
                }
                className="mt-1 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink-primary"
              >
                <option value={0}>เฉพาะวันครบกำหนดส่ง</option>
                <option value={1}>ล่วงหน้า 1 วัน</option>
                <option value={3}>ล่วงหน้า 3 วัน</option>
                <option value={7}>ล่วงหน้า 7 วัน</option>
              </select>
            </div>
          </div>
        </SurfaceCard>

        {/* Backup & Restore Card */}
        <SurfaceCard padding="lg" aria-labelledby="backup-restore-heading">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <Download className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="backup-restore-heading"
                className="text-base font-semibold text-ink-primary"
              >
                สำรองข้อมูล
              </h2>
              {lastBackupDisplay ? (
                <p className="text-xs text-ink-muted">
                  สำรองล่าสุด: {lastBackupDisplay}
                </p>
              ) : null}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void handleExportJson()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-accent-hover"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>ส่งออก (.json)</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-medium text-ink-primary transition-colors hover:bg-surface-subtle"
            >
              <Upload className="h-4 w-4 text-accent" aria-hidden="true" />
              <span>นำเข้า (.json)</span>
            </button>
          </div>

          {/* Validation & Preview Area */}
          {importValidation ? (
            <div className="mt-5 rounded-2xl border border-border bg-surface-subtle/50 p-4">
              {!importValidation.valid ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-rose-700">
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      ตรวจสอบไฟล์ "{importFileName}" ไม่ผ่าน — ข้อมูลเดิมยังไม่ถูกเปลี่ยนแปลง
                    </span>
                  </div>
                  <ul className="list-disc space-y-1 pl-5 text-xs text-rose-700">
                    {importValidation.errors.map((errMsg, idx) => (
                      <li key={idx}>{errMsg}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <p className="text-sm font-semibold text-ink-primary">
                      ไฟล์ "{importFileName}" พร้อมนำเข้า
                    </p>
                    <p className="mt-0.5 text-xs text-ink-secondary">
                      {importValidation.counts.semesters} ภาคการศึกษา ·{' '}
                      {importValidation.counts.subjects} รายวิชา ·{' '}
                      {importValidation.counts.projects} โปรเจกต์ ·{' '}
                      {importValidation.counts.milestones} ไมล์สโตน ·{' '}
                      {importValidation.counts.tasks} งาน ·{' '}
                      {importValidation.counts.subtasks} งานย่อย
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border-subtle bg-surface p-3">
                      <input
                        type="radio"
                        name="import-strategy"
                        checked={importStrategy === 'replace'}
                        onChange={() => setImportStrategy('replace')}
                        className="mt-0.5 accent-[#47665D]"
                      />
                      <span className="text-xs">
                        <strong className="block text-ink-primary">
                          แทนที่ข้อมูลทั้งหมด
                        </strong>
                        <span className="text-ink-muted">
                          ล้างข้อมูลเดิมในเครื่องแล้วกู้คืนตามไฟล์
                        </span>
                      </span>
                    </label>

                    <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border-subtle bg-surface p-3">
                      <input
                        type="radio"
                        name="import-strategy"
                        checked={importStrategy === 'merge'}
                        onChange={() => setImportStrategy('merge')}
                        className="mt-0.5 accent-[#47665D]"
                      />
                      <span className="text-xs">
                        <strong className="block text-ink-primary">
                          ผสานข้อมูล
                        </strong>
                        <span className="text-ink-muted">
                          เพิ่มรายการใหม่และอัปเดตรายการที่ตรงกัน
                        </span>
                      </span>
                    </label>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmImportOpen(true)}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-accent px-4 text-xs font-medium text-white hover:bg-accent-hover sm:text-sm"
                    >
                      <Upload className="h-4 w-4" aria-hidden="true" />
                      <span>ยืนยันการนำเข้า</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setImportValidation(null);
                        setImportRawPayload(null);
                        setImportFileName(null);
                      }}
                      className="inline-flex min-h-[42px] items-center rounded-xl border border-border bg-surface px-4 text-xs font-medium text-ink-secondary hover:bg-surface-subtle"
                    >
                      ยกเลิก
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </SurfaceCard>

        {/* Advanced & System Info (Collapsed by default) */}
        <div className="space-y-4">
          <button
            type="button"
            aria-expanded={showAdvanced}
            onClick={() => setShowAdvanced((prev) => !prev)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-border-subtle bg-surface px-3.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink-primary"
          >
            <span>ขั้นสูงและข้อมูลระบบ</span>
            {showAdvanced ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {showAdvanced ? (
            <div className="space-y-6">
              <SurfaceCard padding="lg" aria-labelledby="db-diagnostics-heading">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
                      <Database className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <h2
                      id="db-diagnostics-heading"
                      className="text-base font-semibold text-ink-primary"
                    >
                      ข้อมูลระบบ
                    </h2>
                  </div>
                  <Badge tone={dbStatus.state === 'ready' ? 'accent' : 'neutral'}>
                    {dbStatus.state === 'ready' ? 'พร้อมใช้งาน' : dbStatus.state}
                  </Badge>
                </div>

                <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-border-subtle bg-surface-subtle/50 px-4 py-3">
                    <dt className="text-xs text-ink-muted">ฐานข้อมูล</dt>
                    <dd className="mt-1 font-mono text-sm font-medium text-ink-primary">
                      {dbStatus.dbName}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-border-subtle bg-surface-subtle/50 px-4 py-3">
                    <dt className="text-xs text-ink-muted">เวอร์ชันสกีมา</dt>
                    <dd className="mt-1 font-mono text-sm font-medium text-ink-primary">
                      v{settings?.schemaVersion ?? dbStatus.schemaVersion}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-border-subtle bg-surface-subtle/50 px-4 py-3">
                    <dt className="text-xs text-ink-muted">การจัดเก็บข้อมูล</dt>
                    <dd className="mt-1 flex items-center gap-1.5 text-sm font-medium text-ink-primary">
                      <HardDrive className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                      <span>{getPersistenceLabel(dbStatus.persistence)}</span>
                    </dd>
                  </div>
                </dl>

                <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                  {storeEntries.map((entry) => (
                    <div
                      key={entry.key}
                      className="flex items-center justify-between rounded-xl border border-border-subtle bg-surface px-3.5 py-2.5"
                    >
                      <span className="text-xs text-ink-secondary">
                        {entry.label}
                      </span>
                      <span className="font-mono text-sm font-semibold text-ink-primary">
                        {entry.count}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="mt-5 border-t border-border-subtle pt-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-ink-secondary">
                    <Smartphone className="h-4 w-4 text-accent" aria-hidden="true" />
                    <span>สถานะ PWA</span>
                  </div>
                  <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="rounded-xl border border-border-subtle bg-surface-subtle/40 px-4 py-3">
                      <dt className="text-xs text-ink-muted">Manifest</dt>
                      <dd className="mt-1 text-sm font-medium text-ink-primary">
                        {pwaSummary?.hasManifestLink ? 'พร้อมใช้งาน' : 'กำลังตรวจสอบ'}
                      </dd>
                    </div>
                    <div className="rounded-xl border border-border-subtle bg-surface-subtle/40 px-4 py-3">
                      <dt className="text-xs text-ink-muted">โหมดการแสดงผล</dt>
                      <dd className="mt-1 text-sm font-medium text-ink-primary">
                        {pwaSummary?.isStandalone ? 'Standalone App' : 'เบราว์เซอร์'}
                      </dd>
                    </div>
                    <div className="rounded-xl border border-border-subtle bg-surface-subtle/40 px-4 py-3">
                      <dt className="text-xs text-ink-muted">Service Worker</dt>
                      <dd className="mt-1 text-sm font-medium text-ink-primary">
                        {pwaSummary?.serviceWorkerRegistered
                          ? 'ลงทะเบียนแล้ว'
                          : pwaSummary?.serviceWorkerSupported
                            ? 'รองรับ (เบราว์เซอร์)'
                            : 'เบราว์เซอร์ไม่รองรับ'}
                      </dd>
                    </div>
                  </dl>
                </div>
              </SurfaceCard>

              <DataMigrationCard counts={counts} era={era} />
            </div>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirmImportOpen}
        onClose={() => setConfirmImportOpen(false)}
        title="ยืนยันการนำเข้าข้อมูลสำรอง"
        description={
          importStrategy === 'replace'
            ? `ต้องการล้างข้อมูลปัจจุบันและแทนที่ด้วยข้อมูลจากไฟล์ "${importFileName ?? ''}" ใช่หรือไม่?`
            : `ต้องการผสานข้อมูลจากไฟล์ "${importFileName ?? ''}" เข้ากับข้อมูลปัจจุบันใช่หรือไม่?`
        }
        confirmLabel="นำเข้าข้อมูล"
        tone={importStrategy === 'replace' ? 'danger' : 'accent'}
        onConfirm={handleConfirmImport}
      />
    </div>
  );
}
