import {
  AlertTriangle,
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
import { formatThaiDate, getBangkokNowParts } from '@/utils';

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

function getSyncBadgeProps(
  enabled: boolean,
  status: SyncStatus,
  pendingCount: number,
  conflictCount: number,
): { tone: 'neutral' | 'accent' | 'sage' | 'butter' | 'rose'; label: string } {
  if (!enabled || status === 'disabled') {
    return { tone: 'neutral', label: 'ปิดอยู่' };
  }
  switch (status) {
    case 'syncing':
      return { tone: 'accent', label: 'กำลังซิงก์...' };
    case 'conflict':
      return { tone: 'butter', label: `ขัดแย้ง (${conflictCount})` };
    case 'offline_pending':
      return {
        tone: 'butter',
        label: pendingCount > 0 ? `รอซิงก์ ${pendingCount}` : 'ออฟไลน์',
      };
    case 'error':
      return { tone: 'rose', label: 'ซิงก์ขัดข้อง' };
    case 'synced':
      return { tone: 'sage', label: 'ซิงก์แล้ว' };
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
    return '(ถูกลบแล้ว)';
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
    lastSyncedAt,
    pendingOutboxCount,
    conflicts,
    resolvingConflictKey,
    error,
    enableSync,
    disableSync,
    syncNow,
    resolveConflict,
    clearError,
  } = useSync();

  if (!isAuthenticated || !user) {
    return null;
  }

  const badge = getSyncBadgeProps(
    enabled,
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
          <h2
            id="cloud-sync-heading"
            className="text-base font-semibold text-ink-primary"
          >
            ซิงก์ข้ามอุปกรณ์
          </h2>
        </div>
        <Badge tone={badge.tone}>{badge.label}</Badge>
      </div>

      <div className="mt-4 space-y-3.5">
        {!enabled ? (
          <div className="flex flex-col gap-3 rounded-2xl border border-border-subtle bg-surface-subtle/40 p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-ink-secondary">
              ซิงก์ข้อมูลระหว่างอุปกรณ์ของคุณอัตโนมัติ
            </p>

            <button
              type="button"
              disabled={isSyncing}
              onClick={() => void enableSync()}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-accent-hover disabled:opacity-60"
            >
              <Cloud className="h-4 w-4" aria-hidden="true" />
              <span>เปิดซิงก์อัตโนมัติ</span>
            </button>
          </div>
        ) : (
          <>
            {/* Compact Status Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface-subtle/45 px-4 py-2.5 text-xs">
              <span className="text-ink-secondary">
                ซิงก์ล่าสุด:{' '}
                <strong className="font-medium text-ink-primary">
                  {lastSyncedAt
                    ? formatThaiTimestamp(lastSyncedAt, era)
                    : 'กำลังเริ่มต้น...'}
                </strong>
              </span>
              {pendingOutboxCount > 0 ? (
                <Badge tone="butter">รอส่ง {pendingOutboxCount}</Badge>
              ) : null}
            </div>

            {!isOnline ? (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/75 px-3.5 py-2.5 text-xs text-amber-900"
              >
                <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  ออฟไลน์ · รอซิงก์ {pendingOutboxCount} รายการเมื่อกลับมาออนไลน์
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
                <span>{isSyncing ? 'กำลังซิงก์...' : 'ซิงก์ตอนนี้'}</span>
              </button>

              <button
                type="button"
                disabled={isSyncing}
                onClick={() => void disableSync()}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-medium text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink-primary disabled:opacity-60"
              >
                <PauseCircle className="h-4 w-4" aria-hidden="true" />
                <span>ปิดซิงก์</span>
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
                      พบข้อมูลขัดแย้ง ({conflicts.length} รายการ)
                    </p>
                    <p className="mt-0.5 leading-relaxed">
                      เลือกฝั่งที่ต้องการเก็บเป็นข้อมูลหลัก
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
                            {MIGRATION_TABLE_LABELS_TH[conflict.table]} ·{' '}
                            {conflict.displayLabel}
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
                              ในเครื่องนี้
                            </span>
                            <pre className="mt-1 max-h-28 overflow-auto font-mono text-[11px] whitespace-pre-wrap text-ink-secondary">
                              {formatConflictSidePreview(conflict, 'local')}
                            </pre>
                          </div>

                          <div className="rounded-lg bg-surface-subtle/60 p-2.5">
                            <span className="block font-medium text-ink-primary">
                              บนคลาวด์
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
                              : 'ใช้ข้อมูลในเครื่องนี้'}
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
                              : 'ใช้ข้อมูลบนคลาวด์'}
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
