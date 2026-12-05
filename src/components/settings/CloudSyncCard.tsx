import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Loader2,
  PauseCircle,
  RefreshCw,
  ShieldAlert,
  WifiOff,
} from 'lucide-react';
import { Badge, SurfaceCard } from '@/components/ui';
import { useAuth, useSync } from '@/hooks';
import { MIGRATION_TABLE_LABELS_TH } from '@/migration';
import type { SyncConflictRecord, SyncStatus } from '@/sync';
import type { CalendarEra } from '@/types';
import { cn, formatThaiDate, getBangkokNowParts } from '@/utils';

export interface CloudSyncCardProps {
  era: CalendarEra;
}

function formatThaiTimestamp(isoTimestamp: string, era: CalendarEra): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return isoTimestamp;
  }
  const parts = getBangkokNowParts(date);
  const dateText = formatThaiDate(parts.isoDate, { style: 'medium', era });
  const hh = String(parts.hour).padStart(2, '0');
  const mm = String(parts.minute).padStart(2, '0');
  return `${dateText} เวลา ${hh}:${mm} น.`;
}

function formatShortDeviceId(deviceId: string): string {
  if (deviceId.length <= 14) {
    return deviceId;
  }
  return `${deviceId.slice(0, 8)}...${deviceId.slice(-4)}`;
}

function getSyncBadgeProps(
  enabled: boolean,
  status: SyncStatus,
  pendingCount: number,
  conflictCount: number,
): { tone: 'neutral' | 'accent' | 'sage' | 'butter' | 'rose'; label: string } {
  if (!enabled || status === 'disabled') {
    return { tone: 'neutral', label: 'ยังไม่เปิดใช้งาน' };
  }
  switch (status) {
    case 'syncing':
      return { tone: 'accent', label: 'กำลังซิงก์...' };
    case 'conflict':
      return { tone: 'butter', label: `พบขัดแย้ง (${conflictCount})` };
    case 'offline_pending':
      return {
        tone: 'butter',
        label:
          pendingCount > 0 ? `ออฟไลน์ · รอส่ง ${pendingCount}` : 'ออฟไลน์',
      };
    case 'error':
      return { tone: 'rose', label: 'ซิงก์ขัดข้อง' };
    case 'synced':
      return { tone: 'sage', label: 'ซิงก์ล่าสุดแล้ว' };
    case 'idle':
    default:
      return { tone: 'accent', label: 'พร้อมซิงก์' };
  }
}

function formatConflictSidePreview(
  conflict: SyncConflictRecord,
  side: 'local' | 'remote',
): string {
  const deleted =
    side === 'local' ? conflict.localDeleted : conflict.remoteDeleted;
  const record =
    side === 'local' ? conflict.localRecord : conflict.remoteRecord;

  if (deleted || !record) {
    return '(รายการนี้ถูกลบแล้ว)';
  }

  if (conflict.differingFields.length > 0 && !conflict.differingFields.includes('_deleted')) {
    const subset = Object.fromEntries(
      conflict.differingFields.map((field) => [field, record[field] ?? null]),
    );
    return JSON.stringify(subset, null, 2);
  }

  return JSON.stringify(record, null, 2);
}

export function CloudSyncCard({ era }: CloudSyncCardProps) {
  const { isAuthenticated, user } = useAuth();
  const {
    enabled,
    status,
    isSyncing,
    isOnline,
    deviceId,
    lastSyncedAt,
    pendingOutboxCount,
    conflicts,
    resolvingConflictKey,
    error,
    lastCycleSummary,
    enableSync,
    disableSync,
    syncNow,
    resolveConflict,
    clearError,
  } = useSync();

  const badge = getSyncBadgeProps(
    isAuthenticated && enabled,
    status,
    pendingOutboxCount,
    conflicts.length,
  );

  return (
    <SurfaceCard padding="lg" aria-labelledby="cloud-sync-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <Cloud className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="cloud-sync-heading"
              className="text-base font-semibold text-ink-primary"
            >
              ซิงก์ข้อมูลข้ามอุปกรณ์อัตโนมัติ (Phase 3)
            </h2>
            <p className="text-xs text-ink-muted">
              ซิงก์สองทางแบบ Offline-First ระหว่าง iPhone, iPad และคอมพิวเตอร์พร้อมจัดการ Conflict
            </p>
          </div>
        </div>
        <Badge tone={badge.tone}>{badge.label}</Badge>
      </div>

      <div className="mt-5 space-y-4">
        {!isAuthenticated || !user ? (
          <div className="rounded-2xl border border-border-subtle bg-surface-subtle/40 p-4 text-xs leading-relaxed text-ink-secondary">
            <p className="text-sm font-medium text-ink-primary">
              ต้องเข้าสู่ระบบด้วย Google ก่อนเปิดใช้งานซิงก์ข้ามอุปกรณ์
            </p>
            <p className="mt-1">
              เมื่อเข้าสู่ระบบแล้ว คุณสามารถเปิดใช้งานซิงก์อัตโนมัติระหว่างอุปกรณ์ได้ในส่วนนี้
              โดยข้อมูลทั้งหมดในเครื่อง (IndexedDB) ยังคงใช้งานแบบออฟไลน์ได้ตลอดเวลา
            </p>
          </div>
        ) : !enabled ? (
          <div className="space-y-3 rounded-2xl border border-border-subtle bg-surface-subtle/40 p-4">
            <div className="space-y-1 text-xs leading-relaxed text-ink-secondary">
              <p className="text-sm font-medium text-ink-primary">
                พร้อมเปิดใช้งานซิงก์ข้ามอุปกรณ์สำหรับบัญชี {user.email ?? 'Google'}
              </p>
              <p>
                ระบบจะอัปเดตข้อมูลทั้งสองทางอัตโนมัติ เก็บคิวงานที่แก้ตอนออฟไลน์ (Outbox),
                รองรับการลบข้ามเครื่องอย่างปลอดภัย (Tombstones) และจัดการกรณี{' '}
                <code className="font-mono">app-settings</code>{' '}
                ต่างกันเฉพาะเวลาให้โดยอัตโนมัติ ส่วนการแก้ไขชนกันจริงจะให้คุณเลือกเก็บฝั่งที่ต้องการได้เสมอ
              </p>
            </div>

            <button
              type="button"
              disabled={isSyncing}
              onClick={() => void enableSync()}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-accent-hover disabled:opacity-60"
            >
              <Cloud className="h-4 w-4" aria-hidden="true" />
              <span>เปิดใช้งานซิงก์ข้ามอุปกรณ์</span>
            </button>
          </div>
        ) : (
          <>
            {/* Enabled metrics & controls */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl border border-border-subtle bg-surface-subtle/50 px-3.5 py-2.5 text-xs">
                <span className="block text-ink-muted">ซิงก์ล่าสุด</span>
                <span className="mt-0.5 block font-medium text-ink-primary">
                  {lastSyncedAt
                    ? formatThaiTimestamp(lastSyncedAt, era)
                    : 'กำลังเริ่มต้น...'}
                </span>
              </div>
              <div className="rounded-xl border border-border-subtle bg-surface-subtle/50 px-3.5 py-2.5 text-xs">
                <span className="block text-ink-muted">รอส่งขึ้นคลาวด์</span>
                <span className="mt-0.5 block font-mono text-sm font-semibold text-ink-primary">
                  {pendingOutboxCount}
                </span>
              </div>
              <div className="rounded-xl border border-border-subtle bg-surface-subtle/50 px-3.5 py-2.5 text-xs">
                <span className="block text-ink-muted">รายการขัดแย้ง</span>
                <span
                  className={cn(
                    'mt-0.5 block font-mono text-sm font-semibold',
                    conflicts.length > 0 ? 'text-rose-700' : 'text-ink-primary',
                  )}
                >
                  {conflicts.length}
                </span>
              </div>
              <div className="rounded-xl border border-border-subtle bg-surface-subtle/50 px-3.5 py-2.5 text-xs">
                <span className="block text-ink-muted">อุปกรณ์นี้</span>
                <span className="mt-0.5 block font-mono text-xs font-medium text-ink-primary">
                  {formatShortDeviceId(deviceId)}
                </span>
              </div>
            </div>

            {!isOnline ? (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/75 px-4 py-3 text-xs text-amber-900"
              >
                <WifiOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  ขณะนี้อุปกรณ์กำลังออฟไลน์ — การเพิ่ม แก้ไข หรือลบข้อมูลยังคงบันทึกในเครื่องและเข้าคิวรอส่ง
                  ({pendingOutboxCount} รายการ) เมื่อกลับมาออนไลน์ระบบจะซิงก์ให้อัตโนมัติ
                </span>
              </div>
            ) : null}

            {lastCycleSummary?.autoAlignedSettings ? (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-accent/25 bg-accent-soft/40 px-4 py-3 text-xs text-ink-secondary"
              >
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-accent"
                  aria-hidden="true"
                />
                <span>
                  ปรับเวลาบันทึกของ <code className="font-mono">app-settings</code>{' '}
                  ให้ตรงกับบนคลาวด์โดยอัตโนมัติเรียบร้อยแล้ว (ค่าการตั้งค่าทั้งหมดตรงกัน 100%)
                </span>
              </div>
            ) : null}

            {error ? (
              <div
                role="alert"
                className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/75 px-4 py-3 text-xs text-rose-800"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{error.messageTh}</span>
                </div>
                <button
                  type="button"
                  onClick={clearError}
                  className="shrink-0 font-medium underline underline-offset-2"
                >
                  ปิด
                </button>
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={isSyncing || !isOnline}
                onClick={() => void syncNow()}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSyncing ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{isSyncing ? 'กำลังซิงก์ข้อมูล...' : 'ซิงก์ตอนนี้'}</span>
              </button>

              <button
                type="button"
                disabled={isSyncing}
                onClick={() => void disableSync()}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-medium text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink-primary disabled:opacity-60"
              >
                <PauseCircle className="h-4 w-4" aria-hidden="true" />
                <span>หยุดพักซิงก์อัตโนมัติ</span>
              </button>
            </div>

            {/* Interactive Conflict Resolution Panel */}
            {conflicts.length > 0 ? (
              <div
                role="region"
                aria-label="จัดการข้อมูลที่ขัดแย้ง"
                className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/75 p-4 text-xs text-amber-950"
              >
                <div className="flex items-start gap-2.5">
                  <ShieldAlert
                    className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-sm font-semibold">
                      พบข้อมูลที่แก้ไขชนกันระหว่างอุปกรณ์ ({conflicts.length} รายการ)
                    </p>
                    <p className="mt-0.5 leading-relaxed">
                      เพื่อป้องกันข้อมูลสูญหาย กรุณาเลือกฝั่งที่ต้องการเก็บเป็นข้อมูลหลักในแต่ละรายการ
                    </p>
                  </div>
                </div>

                <ul className="space-y-3">
                  {conflicts.map((conflict) => {
                    const isBusy = resolvingConflictKey === conflict.conflictKey;
                    const isDeleteEditConflict =
                      conflict.localDeleted || conflict.remoteDeleted;
                    return (
                      <li
                        key={conflict.conflictKey}
                        className="space-y-3 rounded-xl border border-amber-200 bg-surface p-3.5"
                      >
                        <div>
                          <p className="font-semibold text-ink-primary">
                            {MIGRATION_TABLE_LABELS_TH[conflict.table]} ({conflict.table}) ·{' '}
                            {conflict.displayLabel}{' '}
                            <code className="font-mono text-[11px] text-ink-muted">
                              [{conflict.recordId}]
                            </code>
                          </p>
                          <p className="mt-0.5 text-ink-secondary">
                            {isDeleteEditConflict
                              ? conflict.localDeleted
                                ? 'ลบในเครื่องนี้ แต่ถูกแก้ไขบนคลาวด์'
                                : 'แก้ไขในเครื่องนี้ แต่ถูกลบบนคลาวด์'
                              : `ฟิลด์ที่แตกต่าง: ${conflict.differingFields.join(', ')}`}
                          </p>
                        </div>

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <div className="rounded-lg bg-surface-subtle/60 p-2.5">
                            <span className="block font-medium text-ink-primary">
                              ในเครื่องนี้ (Local)
                            </span>
                            <pre className="mt-1 max-h-28 overflow-auto font-mono text-[11px] whitespace-pre-wrap text-ink-secondary">
                              {formatConflictSidePreview(conflict, 'local')}
                            </pre>
                          </div>

                          <div className="rounded-lg bg-surface-subtle/60 p-2.5">
                            <span className="block font-medium text-ink-primary">
                              บนคลาวด์ (Firestore)
                            </span>
                            <pre className="mt-1 max-h-28 overflow-auto font-mono text-[11px] whitespace-pre-wrap text-ink-secondary">
                              {formatConflictSidePreview(conflict, 'remote')}
                            </pre>
                          </div>
                        </div>

                        <div className="flex flex-col gap-2 sm:flex-row">
                          <button
                            type="button"
                            disabled={Boolean(resolvingConflictKey)}
                            onClick={() =>
                              void resolveConflict(
                                conflict.conflictKey,
                                'keep_local',
                              )
                            }
                            className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-border bg-surface px-3 text-xs font-medium text-ink-primary transition-colors hover:bg-surface-subtle disabled:opacity-50"
                          >
                            {isBusy
                              ? 'กำลังบันทึก...'
                              : 'เก็บข้อมูลในเครื่อง (ส่งขึ้นคลาวด์)'}
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(resolvingConflictKey)}
                            onClick={() =>
                              void resolveConflict(
                                conflict.conflictKey,
                                'keep_remote',
                              )
                            }
                            className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-accent px-3 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
                          >
                            {isBusy
                              ? 'กำลังบันทึก...'
                              : 'ใช้ข้อมูลบนคลาวด์ (อัปเดตลงเครื่อง)'}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
          </>
        )}
      </div>
    </SurfaceCard>
  );
}
