import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Database,
  Download,
  Globe2,
  HardDrive,
  Info,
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
      return 'เปิดใช้งานพื้นที่จัดเก็บถาวรแล้ว';
    case 'not-granted':
      return 'จัดเก็บแบบมาตรฐานของเบราว์เซอร์';
    case 'unsupported':
      return 'ขึ้นอยู่กับนโยบายเบราว์เซอร์';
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
        text: 'ปิดการแจ้งเตือนในเครื่องแล้ว',
      });
      return;
    }

    const perm = await requestNotificationPermission();
    setNotifPermission(perm);

    if (perm === 'unsupported') {
      setStatusMessage({
        type: 'error',
        text: 'เบราว์เซอร์นี้ไม่รองรับ Web Notifications API',
      });
      return;
    }

    if (perm !== 'granted') {
      await updateAppSettings({ notificationsEnabled: false });
      setStatusMessage({
        type: 'error',
        text: 'เบราว์เซอร์ยังไม่ได้รับอนุญาตให้แสดงการแจ้งเตือน กรุณาอนุญาตในการตั้งค่าเบราว์เซอร์',
      });
      return;
    }

    await updateAppSettings({ notificationsEnabled: true });
    setStatusMessage({
      type: 'success',
      text: 'เปิดใช้งานการแจ้งเตือนในเครื่องเรียบร้อยแล้ว',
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
        text: `ส่งออกไฟล์สำรองข้อมูล "${filename}" สำเร็จ`,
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
    { key: 'semesters', label: 'ภาคการศึกษา (semesters)', count: counts.semesters },
    { key: 'subjects', label: 'รายวิชา (subjects)', count: counts.subjects },
    { key: 'projects', label: 'โปรเจกต์ (projects)', count: counts.projects },
    { key: 'milestones', label: 'ไมล์สโตน (milestones)', count: counts.milestones },
    { key: 'tasks', label: 'งาน (tasks)', count: counts.tasks },
    { key: 'subtasks', label: 'งานย่อย (subtasks)', count: counts.subtasks },
    { key: 'settings', label: 'การตั้งค่าระบบ (settings)', count: counts.settings },
  ];

  const lastBackupDisplay = settings?.lastBackupAt
    ? formatThaiDate(settings.lastBackupAt.slice(0, 10), { style: 'medium', era })
    : 'ยังไม่เคยสำรองข้อมูล';

  return (
    <div>
      <PageHeader
        title="ตั้งค่าและสำรองข้อมูล"
        subtitle="จัดการบัญชี Google ภาคเรียนปัจจุบัน การแสดงผลวันที่ ธีม การแจ้งเตือน และการสำรองข้อมูล JSON"
      />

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
        <DataMigrationCard counts={counts} era={era} />

        {/* General Preferences Card */}
        <SurfaceCard padding="lg" aria-labelledby="locale-settings-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <Globe2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2
                  id="locale-settings-heading"
                  className="text-base font-semibold text-ink-primary"
                >
                  การตั้งค่าทั่วไปและปฏิทิน
                </h2>
                <p className="text-xs text-ink-muted">
                  เปลี่ยนแปลงแล้วบันทึกอัตโนมัติใน IndexedDB ทันที
                </p>
              </div>
            </div>
            <Badge tone="accent">บันทึกอัตโนมัติ</Badge>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
                รูปแบบปีปฏิทิน
              </span>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {(
                  [
                    { value: 'BE', label: 'พ.ศ. (2569)' },
                    { value: 'CE', label: 'ค.ศ. (2026)' },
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
                ธีมการแสดงผล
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

          <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-border-subtle pt-4 text-xs sm:grid-cols-3">
            <div className="rounded-xl border border-border-subtle bg-surface-subtle/40 px-3.5 py-2.5">
              <dt className="text-ink-muted">ภาษาหลัก</dt>
              <dd className="mt-0.5 font-medium text-ink-primary">
                ไทย ({settings?.locale ?? 'th-TH'})
              </dd>
            </div>
            <div className="rounded-xl border border-border-subtle bg-surface-subtle/40 px-3.5 py-2.5">
              <dt className="text-ink-muted">วันแรกของสัปดาห์</dt>
              <dd className="mt-0.5 font-medium text-ink-primary">วันจันทร์</dd>
            </div>
            <div className="rounded-xl border border-border-subtle bg-surface-subtle/40 px-3.5 py-2.5">
              <dt className="text-ink-muted">เขตเวลาเริ่มต้น</dt>
              <dd className="mt-0.5 font-medium text-ink-primary">
                {settings?.timezone ?? 'Asia/Bangkok'} (UTC+7)
              </dd>
            </div>
          </dl>
        </SurfaceCard>

        {/* Local Notifications Card */}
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
                  การแจ้งเตือนกำหนดส่งในเครื่อง
                </h2>
                <p className="text-xs text-ink-muted">
                  สิทธิ์เบราว์เซอร์: {getPermissionLabel(notifPermission)}
                </p>
              </div>
            </div>
            <Badge
              tone={
                settings?.notificationsEnabled && notifPermission === 'granted'
                  ? 'accent'
                  : 'neutral'
              }
            >
              {settings?.notificationsEnabled ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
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
                    : 'เปิดการแจ้งเตือนกำหนดส่ง'}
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
                  ทดสอบแจ้งเตือน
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

          <p className="mt-3 text-xs leading-relaxed text-ink-muted">
            หมายเหตุ: การแจ้งเตือนทำงานผ่านเบราว์เซอร์เฉพาะขณะที่เปิดแอปนี้ไว้เท่านั้น
            ไม่ได้ส่งการแจ้งเตือนเบื้องหลังเมื่อปิดแอปหรือเบราว์เซอร์
          </p>
        </SurfaceCard>

        {/* Backup & Restore Card */}
        <SurfaceCard padding="lg" aria-labelledby="backup-restore-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <Download className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2
                  id="backup-restore-heading"
                  className="text-base font-semibold text-ink-primary"
                >
                  สำรองและกู้คืนข้อมูล (JSON Backup & Restore)
                </h2>
                <p className="text-xs text-ink-muted">
                  สำรองข้อมูลล่าสุด: {lastBackupDisplay}
                </p>
              </div>
            </div>
            <Badge tone="neutral">Schema v{settings?.schemaVersion ?? dbStatus.schemaVersion}</Badge>
          </div>

          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void handleExportJson()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-accent-hover"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>ส่งออกข้อมูลทั้งหมด (.json)</span>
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
              <span>เลือกไฟล์สำรองข้อมูล (.json)</span>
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
                      ตรวจสอบไฟล์ "{importFileName}" ไม่ผ่าน — ข้อมูลเดิมของคุณยังไม่ถูกเปลี่ยนแปลง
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
                      ตรวจสอบไฟล์ "{importFileName}" ถูกต้องพร้อมนำเข้า
                    </p>
                    <p className="mt-0.5 text-xs text-ink-secondary">
                      สรุปข้อมูลในไฟล์: {importValidation.counts.semesters}{' '}
                      ภาคการศึกษา · {importValidation.counts.subjects} รายวิชา ·{' '}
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
                          แทนที่ข้อมูลทั้งหมด (Replace)
                        </strong>
                        <span className="text-ink-muted">
                          ล้างข้อมูลเดิมในเครื่องแล้วกู้คืนตามไฟล์สำรอง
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
                          ผสานข้อมูล (Merge)
                        </strong>
                        <span className="text-ink-muted">
                          เพิ่มรายการใหม่และอัปเดตรายการที่มี id ตรงกัน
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
                      <span>ยืนยันการนำเข้าข้อมูล</span>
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
                      ยกเลิกไฟล์นี้
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </SurfaceCard>

        {/* Local-First IndexedDB & PWA Diagnostics Card */}
        <SurfaceCard padding="lg" aria-labelledby="db-diagnostics-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <Database className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2
                  id="db-diagnostics-heading"
                  className="text-base font-semibold text-ink-primary"
                >
                  ข้อมูลแอปและสถานะฐานข้อมูล Local-First (IndexedDB)
                </h2>
                <p className="text-xs text-ink-muted">
                  จัดเก็บข้อมูลทั้งหมดบนอุปกรณ์ของคุณโดยไม่พึ่งพาเซิร์ฟเวอร์ภายนอก
                </p>
              </div>
            </div>
            <Badge tone={dbStatus.state === 'ready' ? 'accent' : 'neutral'}>
              {dbStatus.state === 'ready' ? 'เชื่อมต่อพร้อมใช้งาน' : dbStatus.state}
            </Badge>
          </div>

          <dl className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-border-subtle bg-surface-subtle/50 px-4 py-3">
              <dt className="text-xs text-ink-muted">ชื่อฐานข้อมูล</dt>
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
              <dt className="text-xs text-ink-muted">การจัดเก็บข้อมูลถาวร</dt>
              <dd className="mt-1 flex items-center gap-1.5 text-sm font-medium text-ink-primary">
                <HardDrive className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                <span>{getPersistenceLabel(dbStatus.persistence)}</span>
              </dd>
            </div>
          </dl>

          <div className="mt-6">
            <h3 className="text-xs font-semibold tracking-wide text-ink-secondary">
              จำนวนข้อมูลจริงในแต่ละตาราง
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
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
          </div>

          <div className="mt-6 border-t border-border-subtle pt-5">
            <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-ink-secondary">
              <Smartphone className="h-4 w-4 text-accent" aria-hidden="true" />
              <span>ความพร้อมใช้งานแบบ PWA</span>
            </div>
            <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-border-subtle bg-surface-subtle/40 px-4 py-3">
                <dt className="text-xs text-ink-muted">Web App Manifest</dt>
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

        <SurfaceCard padding="md" className="bg-surface-subtle/45">
          <div className="flex items-start gap-3">
            <Info
              className="mt-0.5 h-4 w-4 shrink-0 text-accent"
              aria-hidden="true"
            />
            <p className="text-sm leading-relaxed text-ink-secondary">
              Academic Planner เก็บข้อมูลทั้งหมดไว้ในเครื่องของคุณแบบ Local-First
              โดยไม่จำเป็นต้องเข้าสู่ระบบ และในระยะนี้ยังไม่มีการอัปโหลดข้อมูลขึ้นคลาวด์
              แนะนำให้ส่งออกไฟล์สำรองข้อมูล (.json) เป็นระยะเพื่อความปลอดภัยของข้อมูล
            </p>
          </div>
        </SurfaceCard>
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
