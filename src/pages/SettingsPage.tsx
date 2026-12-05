import { useEffect, useState } from 'react';
import { Database, Globe2, HardDrive, Info, Smartphone } from 'lucide-react';
import { PageHeader } from '@/components/layout';
import { Badge, SurfaceCard } from '@/components/ui';
import type {
  AppSettings,
  DatabaseStatus,
  DatabaseStoreCounts,
  StoragePersistenceState,
} from '@/types';
import { getPwaReadinessSummary, type PwaReadinessSummary } from '@/utils';

export interface SettingsPageProps {
  dbStatus: DatabaseStatus;
  settings: AppSettings | undefined;
  counts: DatabaseStoreCounts;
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

export function SettingsPage({
  dbStatus,
  settings,
  counts,
}: SettingsPageProps) {
  const [pwaSummary, setPwaSummary] = useState<PwaReadinessSummary | null>(
    null,
  );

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

  const storeEntries: Array<{ key: string; label: string; count: number }> = [
    { key: 'semesters', label: 'ภาคการศึกษา (semesters)', count: counts.semesters },
    { key: 'subjects', label: 'รายวิชา (subjects)', count: counts.subjects },
    { key: 'projects', label: 'โปรเจกต์ (projects)', count: counts.projects },
    {
      key: 'milestones',
      label: 'ไมล์สโตน (milestones)',
      count: counts.milestones,
    },
    { key: 'tasks', label: 'งาน (tasks)', count: counts.tasks },
    { key: 'subtasks', label: 'งานย่อย (subtasks)', count: counts.subtasks },
    { key: 'settings', label: 'การตั้งค่าระบบ (settings)', count: counts.settings },
  ];

  return (
    <div>
      <PageHeader
        title="ตั้งค่าและสำรองข้อมูล"
        subtitle="ตรวจสอบการตั้งค่าภาษา ปฏิทิน พ.ศ. สถานะฐานข้อมูล Local-First และความพร้อม PWA"
      />

      <div className="space-y-6">
        {/* Locale & Calendar Card */}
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
                  การตั้งค่าภาษาและปฏิทิน
                </h2>
                <p className="text-xs text-ink-muted">
                  อ่านค่าจากตาราง settings ใน IndexedDB โดยตรง
                </p>
              </div>
            </div>
            <Badge tone="accent">บันทึกในเครื่องแล้ว</Badge>
          </div>

          <dl className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-border-subtle bg-surface-subtle/50 px-4 py-3">
              <dt className="text-xs text-ink-muted">ภาษาหลักของระบบ</dt>
              <dd className="mt-1 text-sm font-medium text-ink-primary">
                ไทย ({settings?.locale ?? 'th-TH'})
              </dd>
            </div>
            <div className="rounded-xl border border-border-subtle bg-surface-subtle/50 px-4 py-3">
              <dt className="text-xs text-ink-muted">ระบบปีปฏิทิน</dt>
              <dd className="mt-1 text-sm font-medium text-ink-primary">
                {settings?.calendarEra === 'CE'
                  ? 'คริสต์ศักราช (ค.ศ.)'
                  : 'พุทธศักราช (พ.ศ.)'}
              </dd>
            </div>
            <div className="rounded-xl border border-border-subtle bg-surface-subtle/50 px-4 py-3">
              <dt className="text-xs text-ink-muted">วันเริ่มต้นสัปดาห์</dt>
              <dd className="mt-1 text-sm font-medium text-ink-primary">
                {settings?.weekStartsOn === 1 ? 'วันจันทร์' : 'วันจันทร์'}
              </dd>
            </div>
            <div className="rounded-xl border border-border-subtle bg-surface-subtle/50 px-4 py-3">
              <dt className="text-xs text-ink-muted">เขตเวลาเริ่มต้น</dt>
              <dd className="mt-1 text-sm font-medium text-ink-primary">
                {settings?.timezone ?? 'Asia/Bangkok'} (UTC+7)
              </dd>
            </div>
          </dl>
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
                  สถานะฐานข้อมูล Local-First (IndexedDB)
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
                      ? 'รองรับ (เตรียมไว้สำหรับเฟสถัดไป)'
                      : 'เบราว์เซอร์ไม่รองรับ'}
                </dd>
              </div>
            </dl>
          </div>
        </SurfaceCard>

        {/* Honest Phase 1 Note */}
        <SurfaceCard padding="md" className="bg-surface-subtle/45">
          <div className="flex items-start gap-3">
            <Info
              className="mt-0.5 h-4 w-4 shrink-0 text-accent"
              aria-hidden="true"
            />
            <p className="text-sm leading-relaxed text-ink-secondary">
              การส่งออกและนำเข้าไฟล์สำรองข้อมูล (JSON Backup & Restore)
              รวมถึงตัวเลือกปรับแต่งการตั้งค่าจะถูกพัฒนาเพิ่มเติมในเฟสของระบบตั้งค่าและสำรองข้อมูล
            </p>
          </div>
        </SurfaceCard>
      </div>
    </div>
  );
}
