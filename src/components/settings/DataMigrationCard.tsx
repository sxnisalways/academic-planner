import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { Badge, ConfirmDialog, SurfaceCard } from '@/components/ui';
import {
  createFirestoreMigrationStore,
  getFirebaseAuth,
  getFirebaseFirestore,
} from '@/firebase';
import { useAuth } from '@/hooks';
import {
  buildMigrationPreview,
  executeInitialMigration,
  mapMigrationError,
  MIGRATION_TABLE_LABELS_TH,
  MIGRATION_TABLES,
  sumTableCounts,
  type MigrationErrorInfo,
  type MigrationExecutionResult,
  type MigrationPreview,
  type MigrationProgressEvent,
  type MigrationRunStatus,
} from '@/migration';
import type { CalendarEra, DatabaseStoreCounts } from '@/types';
import { cn, formatThaiDate, getBangkokNowParts } from '@/utils';

export interface DataMigrationCardProps {
  counts: DatabaseStoreCounts;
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

function formatCompactUid(uid: string): string {
  if (uid.length <= 14) {
    return uid;
  }
  return `${uid.slice(0, 6)}...${uid.slice(-4)}`;
}

function getProgressStatusLabel(status: MigrationRunStatus): string {
  switch (status) {
    case 'validating':
      return 'กำลังตรวจสอบความถูกต้องของข้อมูลในเครื่อง...';
    case 'uploading':
      return 'กำลังคัดลอกข้อมูลขึ้น Firestore...';
    case 'verifying':
      return 'กำลังอ่านข้อมูลกลับจากคลาวด์เพื่อยืนยันความถูกต้อง...';
    case 'completed':
      return 'ย้ายข้อมูลและยืนยันความถูกต้องเสร็จสมบูรณ์';
    case 'conflict':
      return 'พบข้อมูลที่ขัดแย้งกับคลาวด์';
    case 'interrupted':
      return 'การย้ายข้อมูลหยุดชะงักชั่วคราว';
    case 'completed_with_errors':
      return 'ย้ายข้อมูลบางส่วนแล้วแต่ยังยืนยันไม่ครบ';
    case 'failed':
      return 'การย้ายข้อมูลยังไม่สำเร็จ';
    case 'pending':
      return 'รอเริ่มดำเนินการ';
  }
}

function getHeaderBadge(params: {
  isAuthenticated: boolean;
  isPreviewLoading: boolean;
  isMigrating: boolean;
  preview: MigrationPreview | null;
  executionResult: MigrationExecutionResult | null;
}): { tone: 'neutral' | 'accent' | 'sage' | 'butter' | 'rose'; label: string } {
  const {
    isAuthenticated,
    isPreviewLoading,
    isMigrating,
    preview,
    executionResult,
  } = params;

  if (!isAuthenticated) {
    return { tone: 'neutral', label: 'ต้องเข้าสู่ระบบก่อน' };
  }
  if (isPreviewLoading || isMigrating) {
    return { tone: 'accent', label: 'กำลังดำเนินการ...' };
  }
  if (executionResult) {
    switch (executionResult.status) {
      case 'completed':
        return { tone: 'sage', label: 'ย้ายและยืนยันแล้ว' };
      case 'conflict':
        return { tone: 'butter', label: 'พบข้อมูลขัดแย้ง' };
      case 'interrupted':
        return { tone: 'rose', label: 'หยุดชะงัก (ทำต่อได้)' };
      case 'completed_with_errors':
        return { tone: 'rose', label: 'ยืนยันไม่ครบถ้วน' };
      case 'failed':
        return { tone: 'rose', label: 'ไม่สำเร็จ' };
      default:
        return { tone: 'neutral', label: 'กำลังตรวจสอบ' };
    }
  }
  if (preview) {
    if (!preview.validation.valid) {
      return { tone: 'rose', label: 'ข้อมูลในเครื่องไม่สมบูรณ์' };
    }
    if (preview.totalConflicts > 0) {
      return { tone: 'butter', label: 'พบข้อมูลขัดแย้ง' };
    }
    return { tone: 'accent', label: 'พร้อมย้ายข้อมูล' };
  }

  return { tone: 'neutral', label: 'ยังไม่เริ่มย้ายข้อมูล' };
}

export function DataMigrationCard({ counts, era }: DataMigrationCardProps) {
  const { user, isAuthenticated } = useAuth();
  const activeUserUid = user?.uid ?? null;

  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [preview, setPreview] = useState<MigrationPreview | null>(null);
  const [previewError, setPreviewError] = useState<MigrationErrorInfo | null>(null);

  const [isMigrating, setIsMigrating] = useState(false);
  const [progress, setProgress] = useState<MigrationProgressEvent | null>(null);
  const [executionResult, setExecutionResult] =
    useState<MigrationExecutionResult | null>(null);

  const [confirmMode, setConfirmMode] = useState<'initial' | 'resume' | null>(
    null,
  );

  // Reset transient preview/report state whenever the signed-in account changes.
  useEffect(() => {
    setPreview(null);
    setPreviewError(null);
    setProgress(null);
    setExecutionResult(null);
    setConfirmMode(null);
  }, [activeUserUid]);

  const totalLocalFromCounts =
    counts.semesters +
    counts.subjects +
    counts.projects +
    counts.milestones +
    counts.tasks +
    counts.subtasks +
    counts.settings;

  const getCurrentAuthUid = (): string | null =>
    getFirebaseAuth()?.currentUser?.uid ?? null;

  const handleCheckPreview = async () => {
    if (!user || isPreviewLoading || isMigrating) {
      return;
    }

    setIsPreviewLoading(true);
    setPreviewError(null);
    setExecutionResult(null);

    try {
      const store = createFirestoreMigrationStore(getFirebaseFirestore());
      const result = await buildMigrationPreview({
        uid: user.uid,
        remoteStore: store,
        getActiveUid: getCurrentAuthUid,
      });
      setPreview(result);
    } catch (err) {
      setPreviewError(mapMigrationError(err));
    } finally {
      setIsPreviewLoading(false);
    }
  };

  const handleConfirmExecute = async () => {
    if (!user || isMigrating || isPreviewLoading) {
      return;
    }

    setIsMigrating(true);
    setPreviewError(null);
    setProgress({
      status: 'validating',
      currentTable: null,
      uploadedRecords: 0,
      totalToUpload: preview?.totalNewUploads ?? 0,
      currentBatch: 0,
      totalBatches: 0,
      percent: 5,
    });

    try {
      const store = createFirestoreMigrationStore(getFirebaseFirestore());
      const result = await executeInitialMigration({
        uid: user.uid,
        remoteStore: store,
        getActiveUid: getCurrentAuthUid,
        onProgress: (event) => {
          setProgress(event);
        },
      });
      setExecutionResult(result);
    } finally {
      setIsMigrating(false);
      setConfirmMode(null);
    }
  };

  const badge = getHeaderBadge({
    isAuthenticated: Boolean(isAuthenticated && user),
    isPreviewLoading,
    isMigrating,
    preview,
    executionResult,
  });

  const latestPreviousRun = preview?.previousRuns[0] ?? null;

  return (
    <SurfaceCard padding="lg" aria-labelledby="data-migration-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <CloudUpload className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="data-migration-heading"
              className="text-base font-semibold text-ink-primary"
            >
              ย้ายข้อมูลเริ่มต้นขึ้นคลาวด์ (Firestore)
            </h2>
            <p className="text-xs text-ink-muted">
              คัดลอกข้อมูลจากเครื่องไปยังบัญชีของคุณเมื่อสั่งงานด้วยตนเองเท่านั้น (Phase 2)
            </p>
          </div>
        </div>
        <Badge tone={badge.tone}>{badge.label}</Badge>
      </div>

      <div className="mt-5 space-y-4">
        {/* Mandatory Local-First Safeguard Notice */}
        <div className="flex items-start gap-2.5 rounded-xl border border-border-subtle bg-surface-subtle/45 px-4 py-3 text-xs leading-relaxed text-ink-secondary">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
          <p>
            ขั้นตอนเป็นการ<strong className="font-semibold text-ink-primary">คัดลอกข้อมูลเพียงครั้งเดียว</strong>โดยคงรหัสข้อมูลเดิมทั้งหมด
            ข้อมูลในเครื่อง (<code className="font-mono">AcademicPlannerDB</code>) ยังอยู่ครบถ้วนเป็นฐานข้อมูลหลัก และไม่มีการซิงก์อัตโนมัติในระยะนี้
          </p>
        </div>

        {/* STATE 1: Not signed in */}
        {!isAuthenticated || !user ? (
          <div className="rounded-2xl border border-border-subtle bg-surface-subtle/40 p-4 text-xs leading-relaxed text-ink-secondary">
            <p className="text-sm font-medium text-ink-primary">
              ต้องเข้าสู่ระบบด้วย Google ก่อนย้ายข้อมูลขึ้นคลาวด์
            </p>
            <p className="mt-1">
              กรุณาเข้าสู่ระบบด้วยบัญชี Google ในการ์ดด้านบนเพื่อตรวจสอบและคัดลอกข้อมูลไปยังพื้นที่ส่วนตัวของคุณบน Firestore
              (ระหว่างนี้คุณยังสามารถใช้งานข้อมูลทั้งหมดในเครื่องได้ตามปกติโดยไม่ต้องเข้าสู่ระบบ)
            </p>
          </div>
        ) : (
          <>
            {/* STATE 4: Uploading / Verifying */}
            {isMigrating && progress ? (
              <div
                role="status"
                aria-live="polite"
                className="space-y-3 rounded-2xl border border-accent/25 bg-accent-soft/35 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
                    <Loader2 className="h-4 w-4 animate-spin text-accent" aria-hidden="true" />
                    <span>{getProgressStatusLabel(progress.status)}</span>
                  </div>
                  <span className="font-mono text-xs font-semibold text-accent">
                    {progress.percent}%
                  </span>
                </div>

                <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface">
                  <div
                    className="h-full rounded-full bg-accent transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.max(4, progress.percent))}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
                  <span>
                    {progress.currentTable
                      ? `ตารางปัจจุบัน: ${MIGRATION_TABLE_LABELS_TH[progress.currentTable]} (${progress.currentTable})`
                      : 'กำลังเตรียมและตรวจสอบข้อมูล...'}
                  </span>
                  <span className="font-mono">
                    อัปโหลดแล้ว {progress.uploadedRecords} / {progress.totalToUpload} รายการ
                    {progress.totalBatches > 0
                      ? ` (ชุดที่ ${progress.currentBatch}/${progress.totalBatches})`
                      : ''}
                  </span>
                </div>
              </div>
            ) : null}

            {/* STATE 6: Completed */}
            {!isMigrating && executionResult?.status === 'completed' ? (
              <div className="space-y-4 rounded-2xl border border-border-subtle bg-surface-subtle/40 p-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
                    <div>
                      <p className="text-sm font-semibold text-ink-primary">
                        ย้ายข้อมูลและตรวจสอบความถูกต้องเสร็จสมบูรณ์
                      </p>
                      <p className="mt-0.5 text-xs text-ink-secondary">
                        ยืนยันข้อมูลบน Firestore แล้ว{' '}
                        <strong className="font-semibold text-ink-primary">
                          {executionResult.verification?.totalVerified ?? 0}
                        </strong>{' '}
                        รายการ · รหัสรอบ <code className="font-mono">{executionResult.migrationId}</code>
                      </p>
                      {executionResult.completedAt ? (
                        <p className="mt-0.5 text-xs text-ink-muted">
                          เวลาที่เสร็จสิ้น:{' '}
                          {formatThaiTimestamp(executionResult.completedAt, era)}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {MIGRATION_TABLES.map((table) => {
                    const verifiedRow = executionResult.verification?.perTable[table];
                    const uploadedCount = executionResult.uploadedCounts[table];
                    const skippedCount = executionResult.skippedMatchingCounts[table];
                    return (
                      <div
                        key={table}
                        className="rounded-xl border border-border-subtle bg-surface px-3.5 py-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-ink-primary">
                            {MIGRATION_TABLE_LABELS_TH[table]}
                          </span>
                          <span className="font-mono font-semibold text-accent">
                            {verifiedRow?.verifiedCount ?? 0}/{verifiedRow?.expectedCount ?? 0}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-ink-muted">
                          อัปโหลดใหม่ {uploadedCount} · ตรงกันเดิม {skippedCount}
                        </p>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-3">
                  <p className="text-xs text-ink-secondary">
                    ข้อมูลในเครื่องของคุณ (IndexedDB) ยังอยู่ครบถ้วน 100%
                  </p>
                  <button
                    type="button"
                    disabled={isPreviewLoading || isMigrating}
                    onClick={() => void handleCheckPreview()}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-surface px-4 text-xs font-medium text-ink-primary transition-colors hover:bg-surface-subtle disabled:opacity-60 sm:text-sm"
                  >
                    <RefreshCw className="h-4 w-4 text-accent" aria-hidden="true" />
                    <span>ตรวจสอบสถานะล่าสุดอีกครั้ง</span>
                  </button>
                </div>
              </div>
            ) : null}

            {/* STATE 5: Interrupted / Failed / Conflict / Completed with errors */}
            {!isMigrating &&
            executionResult &&
            executionResult.status !== 'completed' ? (
              <div className="space-y-4 rounded-2xl border border-rose-200 bg-rose-50/60 p-4">
                <div className="flex items-start gap-2.5 text-rose-800">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  <div className="space-y-1 text-xs leading-relaxed">
                    <p className="text-sm font-semibold">
                      {getProgressStatusLabel(executionResult.status)}
                    </p>
                    <p>
                      {executionResult.error?.messageTh ??
                        'ไม่สามารถดำเนินการย้ายข้อมูลให้ครบทุกขั้นตอนได้'}
                    </p>
                    <p className="font-medium text-rose-700">
                      ข้อมูลทั้งหมดในเครื่อง (IndexedDB) ยังคงปลอดภัยครบถ้วนไม่ถูกลบหรือแก้ไข
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="rounded-xl border border-border-subtle bg-surface px-3 py-2 text-xs">
                    <span className="block text-ink-muted">อัปโหลดสำเร็จรอบนี้</span>
                    <span className="mt-0.5 block font-mono text-sm font-semibold text-ink-primary">
                      {sumTableCounts(executionResult.uploadedCounts)}
                    </span>
                  </div>
                  <div className="rounded-xl border border-border-subtle bg-surface px-3 py-2 text-xs">
                    <span className="block text-ink-muted">ตรงกันบนคลาวด์แล้ว</span>
                    <span className="mt-0.5 block font-mono text-sm font-semibold text-ink-primary">
                      {sumTableCounts(executionResult.skippedMatchingCounts)}
                    </span>
                  </div>
                  <div className="rounded-xl border border-border-subtle bg-surface px-3 py-2 text-xs">
                    <span className="block text-ink-muted">รายการขัดแย้ง</span>
                    <span className="mt-0.5 block font-mono text-sm font-semibold text-ink-primary">
                      {sumTableCounts(executionResult.conflictCounts)}
                    </span>
                  </div>
                  <div className="rounded-xl border border-border-subtle bg-surface px-3 py-2 text-xs">
                    <span className="block text-ink-muted">รายการไม่สำเร็จ</span>
                    <span className="mt-0.5 block font-mono text-sm font-semibold text-rose-700">
                      {sumTableCounts(executionResult.failedCounts)}
                    </span>
                  </div>
                </div>

                {executionResult.lastCheckpoint ? (
                  <p className="text-xs text-ink-secondary">
                    จุดบันทึกความคืบหน้าล่าสุด:{' '}
                    <span className="font-medium">
                      {MIGRATION_TABLE_LABELS_TH[executionResult.lastCheckpoint.table]}
                    </span>{' '}
                    (ชุดที่ {executionResult.lastCheckpoint.batchIndex}/
                    {executionResult.lastCheckpoint.totalBatches})
                  </p>
                ) : null}

                {executionResult.conflicts.length > 0 ? (
                  <div className="space-y-2 rounded-xl border border-amber-200 bg-surface p-3 text-xs">
                    <p className="font-semibold text-ink-primary">
                      รายละเอียดข้อมูลที่ขัดแย้ง ({executionResult.conflicts.length} รายการ — ไม่ได้เขียนทับ)
                    </p>
                    <ul className="max-h-52 space-y-2 overflow-y-auto pr-1">
                      {executionResult.conflicts.map((conflict) => (
                        <li
                          key={`${conflict.table}-${conflict.recordId}`}
                          className="rounded-lg border border-border-subtle bg-surface-subtle/50 p-2.5"
                        >
                          <p className="font-medium text-ink-primary">
                            {MIGRATION_TABLE_LABELS_TH[conflict.table]} ({conflict.table}) ·{' '}
                            {conflict.displayLabel}{' '}
                            <code className="font-mono text-[11px] text-ink-muted">
                              [{conflict.recordId}]
                            </code>
                          </p>
                          <p className="mt-0.5 text-ink-secondary">
                            ฟิลด์ที่แตกต่าง: {conflict.differingFields.join(', ')}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {executionResult.failedRecords.length > 0 ? (
                  <div className="space-y-1.5 rounded-xl border border-rose-200 bg-surface p-3 text-xs">
                    <p className="font-semibold text-rose-800">
                      รายการที่อัปโหลดไม่สำเร็จ ({executionResult.failedRecords.length} รายการ)
                    </p>
                    <ul className="max-h-36 list-disc space-y-1 overflow-y-auto pl-5 text-rose-700">
                      {executionResult.failedRecords.slice(0, 15).map((item) => (
                        <li key={`${item.table}-${item.recordId}`}>
                          {MIGRATION_TABLE_LABELS_TH[item.table]} ({item.table}) [
                          <code className="font-mono">{item.recordId}</code>]
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {executionResult.verification &&
                !executionResult.verification.verified ? (
                  <div className="space-y-1.5 rounded-xl border border-rose-200 bg-surface p-3 text-xs">
                    <p className="font-semibold text-rose-800">
                      รายการที่ตรวจสอบไม่ผ่านหลังอัปโหลด (
                      {executionResult.verification.mismatches.length} รายการ)
                    </p>
                    <ul className="max-h-40 list-disc space-y-1 overflow-y-auto pl-5 text-rose-700">
                      {executionResult.verification.mismatches.slice(0, 20).map((mismatch) => (
                        <li key={`${mismatch.table}-${mismatch.recordId}`}>
                          {mismatch.messageTh}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                <div className="flex flex-wrap gap-2.5 pt-1">
                  {executionResult.status !== 'conflict' ? (
                    <button
                      type="button"
                      disabled={isMigrating || isPreviewLoading}
                      onClick={() => setConfirmMode('resume')}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-accent-hover disabled:opacity-60"
                    >
                      <RefreshCw className="h-4 w-4" aria-hidden="true" />
                      <span>ดำเนินการต่อ / ลองใหม่อย่างปลอดภัย</span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    disabled={isMigrating || isPreviewLoading}
                    onClick={() => void handleCheckPreview()}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-medium text-ink-primary transition-colors hover:bg-surface-subtle disabled:opacity-60"
                  >
                    <span>ตรวจสอบและดูตัวอย่างใหม่</span>
                  </button>
                </div>
              </div>
            ) : null}

            {/* STATE 2 & 3: Local summary, Validation Check, & Preview before starting */}
            {!isMigrating && !executionResult ? (
              <div className="space-y-4">
                <div className="rounded-2xl border border-border-subtle bg-surface-subtle/40 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-ink-primary">
                        สรุปข้อมูลในเครื่องพร้อมสำหรับตรวจสอบ
                      </h3>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        รวมทั้งหมด {totalLocalFromCounts} รายการ จาก 7 ตารางใน IndexedDB
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isPreviewLoading || isMigrating}
                      onClick={() => void handleCheckPreview()}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-medium text-ink-primary shadow-xs transition-colors hover:bg-surface-subtle disabled:opacity-60"
                    >
                      {isPreviewLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin text-accent" aria-hidden="true" />
                      ) : (
                        <RefreshCw className="h-4 w-4 text-accent" aria-hidden="true" />
                      )}
                      <span>
                        {isPreviewLoading
                          ? 'กำลังตรวจสอบข้อมูล...'
                          : preview
                            ? 'ตรวจสอบข้อมูลและรีเฟรชตัวอย่าง'
                            : 'ตรวจสอบข้อมูลและดูตัวอย่างก่อนย้าย'}
                      </span>
                    </button>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                    {MIGRATION_TABLES.map((table) => (
                      <div
                        key={table}
                        className="rounded-xl border border-border-subtle bg-surface px-3 py-2 text-xs"
                      >
                        <span className="block truncate text-[11px] text-ink-muted">
                          {MIGRATION_TABLE_LABELS_TH[table]}
                        </span>
                        <span className="mt-0.5 block font-mono text-sm font-semibold text-ink-primary">
                          {counts[table]}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {previewError ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50/75 p-4 text-xs text-rose-800"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <div className="space-y-1">
                      <p className="text-sm font-semibold">
                        ไม่สามารถตรวจสอบข้อมูลบนคลาวด์ได้
                      </p>
                      <p>{previewError.messageTh}</p>
                    </div>
                  </div>
                ) : null}

                {preview && !preview.validation.valid ? (
                  <div
                    role="alert"
                    className="space-y-2.5 rounded-2xl border border-rose-200 bg-rose-50/75 p-4 text-xs text-rose-800"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <div>
                        <p className="text-sm font-semibold">
                          พบข้อมูลในเครื่องที่ไม่ผ่านการตรวจสอบ ({preview.validation.issues.length} รายการ)
                        </p>
                        <p className="mt-0.5">
                          ระบบระงับการย้ายข้อมูลไว้ชั่วคราวโดยไม่แก้ไขข้อมูลในเครื่องอัตโนมัติ
                          กรุณาตรวจสอบรายการต่อไปนี้ก่อนเริ่มย้ายข้อมูล
                        </p>
                      </div>
                    </div>

                    <ul className="max-h-52 space-y-1.5 overflow-y-auto rounded-xl border border-rose-200 bg-surface p-3 text-rose-800">
                      {preview.validation.issues.map((issue, idx) => (
                        <li key={`${issue.table}-${issue.recordId ?? idx}`}>
                          <strong>
                            {MIGRATION_TABLE_LABELS_TH[issue.table]} ({issue.table})
                          </strong>
                          {issue.recordId ? (
                            <>
                              {' '}
                              [<code className="font-mono">{issue.recordId}</code>]
                            </>
                          ) : null}
                          : {issue.messageTh}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {preview && preview.validation.valid ? (
                  <div className="space-y-4 rounded-2xl border border-border bg-surface p-4">
                    <div className="flex flex-col gap-2 border-b border-border-subtle pb-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h3 className="text-sm font-semibold text-ink-primary">
                          ตัวอย่างก่อนย้ายข้อมูล (Migration Preview)
                        </h3>
                        <p className="mt-0.5 text-xs text-ink-secondary">
                          บัญชีปลายทาง:{' '}
                          <strong className="font-medium text-ink-primary">
                            {user.email ?? 'ไม่ระบุอีเมล'}
                          </strong>{' '}
                          · UID:{' '}
                          <code className="rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-[11px]">
                            {formatCompactUid(user.uid)}
                          </code>
                        </p>
                      </div>
                      <span className="text-[11px] text-ink-muted">
                        ตรวจสอบเมื่อ {formatThaiTimestamp(preview.checkedAt, era)}
                      </span>
                    </div>

                    {latestPreviousRun &&
                    latestPreviousRun.status !== 'completed' ? (
                      <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
                        พบบันทึกรอบการย้ายข้อมูลก่อนหน้าที่ยังไม่สมบูรณ์ (สถานะ:{' '}
                        <strong>{latestPreviousRun.status}</strong>) —
                        เมื่อกดดำเนินการต่อ ระบบจะข้ามรายการที่ตรงกันแล้วและอัปโหลดเฉพาะส่วนที่ยังขาดโดยไม่เขียนทับ
                      </div>
                    ) : null}

                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                      <div className="rounded-xl border border-border-subtle bg-surface-subtle/50 px-3 py-2 text-xs">
                        <span className="block text-ink-muted">ในเครื่องทั้งหมด</span>
                        <span className="mt-0.5 block font-mono text-sm font-semibold text-ink-primary">
                          {preview.totalLocalRecords}
                        </span>
                      </div>
                      <div className="rounded-xl border border-border-subtle bg-surface-subtle/50 px-3 py-2 text-xs">
                        <span className="block text-ink-muted">บนคลาวด์เดิม</span>
                        <span className="mt-0.5 block font-mono text-sm font-semibold text-ink-primary">
                          {preview.totalRemoteRecords}
                        </span>
                      </div>
                      <div className="rounded-xl border border-border-subtle bg-accent-soft/50 px-3 py-2 text-xs">
                        <span className="block text-accent">จะอัปโหลดใหม่</span>
                        <span className="mt-0.5 block font-mono text-sm font-semibold text-accent">
                          {preview.totalNewUploads}
                        </span>
                      </div>
                      <div className="rounded-xl border border-border-subtle bg-surface-subtle/50 px-3 py-2 text-xs">
                        <span className="block text-ink-muted">ตรงกันอยู่แล้ว</span>
                        <span className="mt-0.5 block font-mono text-sm font-semibold text-ink-primary">
                          {preview.totalMatching}
                        </span>
                      </div>
                      <div className="rounded-xl border border-border-subtle bg-surface-subtle/50 px-3 py-2 text-xs">
                        <span className="block text-ink-muted">รายการขัดแย้ง</span>
                        <span
                          className={cn(
                            'mt-0.5 block font-mono text-sm font-semibold',
                            preview.totalConflicts > 0
                              ? 'text-rose-700'
                              : 'text-ink-primary',
                          )}
                        >
                          {preview.totalConflicts}
                        </span>
                      </div>
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-border-subtle">
                      <table className="w-full min-w-[460px] text-left text-xs">
                        <thead className="bg-surface-subtle/60 text-ink-secondary">
                          <tr>
                            <th className="px-3 py-2 font-medium">ตาราง</th>
                            <th className="px-3 py-2 text-right font-medium">ในเครื่อง</th>
                            <th className="px-3 py-2 text-right font-medium">บนคลาวด์</th>
                            <th className="px-3 py-2 text-right font-medium">อัปโหลดใหม่</th>
                            <th className="px-3 py-2 text-right font-medium">ตรงกันแล้ว</th>
                            <th className="px-3 py-2 text-right font-medium">ขัดแย้ง</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border-subtle bg-surface">
                          {MIGRATION_TABLES.map((table) => {
                            const row = preview.perTable[table];
                            return (
                              <tr key={table}>
                                <td className="px-3 py-2 font-medium text-ink-primary">
                                  {MIGRATION_TABLE_LABELS_TH[table]}
                                </td>
                                <td className="px-3 py-2 text-right font-mono">
                                  {row.localCount}
                                </td>
                                <td className="px-3 py-2 text-right font-mono">
                                  {row.remoteCount}
                                </td>
                                <td className="px-3 py-2 text-right font-mono font-semibold text-accent">
                                  {row.newUploadCount}
                                </td>
                                <td className="px-3 py-2 text-right font-mono">
                                  {row.matchingCount}
                                </td>
                                <td
                                  className={cn(
                                    'px-3 py-2 text-right font-mono font-semibold',
                                    row.conflictCount > 0
                                      ? 'text-rose-700'
                                      : 'text-ink-muted',
                                  )}
                                >
                                  {row.conflictCount}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {preview.totalConflicts > 0 ? (
                      <div
                        role="alert"
                        className="space-y-2.5 rounded-2xl border border-amber-200 bg-amber-50/75 p-4 text-xs text-amber-950"
                      >
                        <div className="flex items-start gap-2.5">
                          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
                          <div className="space-y-1">
                            <p className="text-sm font-semibold">
                              พบข้อมูลที่แตกต่างกันระหว่างในเครื่องกับบนคลาวด์ ({preview.totalConflicts} รายการ)
                            </p>
                            <p>
                              เพื่อป้องกันข้อมูลสูญหาย ระบบจะไม่เขียนทับข้อมูลบนคลาวด์อัตโนมัติ
                              ทั้งข้อมูลในเครื่องและบนคลาวด์ยังคงถูกเก็บรักษาไว้ทั้งสองเวอร์ชัน
                              กรุณาตรวจสอบรายละเอียดด้านล่างก่อนดำเนินการต่อ
                            </p>
                          </div>
                        </div>

                        <ul className="max-h-64 space-y-2 overflow-y-auto pr-1">
                          {preview.conflicts.map((conflict) => (
                            <li
                              key={`${conflict.table}-${conflict.recordId}`}
                              className="rounded-xl border border-amber-200 bg-surface p-3"
                            >
                              <p className="font-semibold text-ink-primary">
                                {MIGRATION_TABLE_LABELS_TH[conflict.table]} ({conflict.table}) ·{' '}
                                {conflict.displayLabel}{' '}
                                <code className="font-mono text-[11px] text-ink-muted">
                                  [{conflict.recordId}]
                                </code>
                              </p>
                              <p className="mt-0.5 text-ink-secondary">
                                ฟิลด์ที่แตกต่าง: {conflict.differingFields.join(', ')}
                              </p>
                              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                                <div className="rounded-lg bg-surface-subtle/60 p-2">
                                  <span className="block font-medium text-ink-primary">
                                    ในเครื่อง (Local)
                                  </span>
                                  <pre className="mt-1 max-h-24 overflow-auto font-mono text-[11px] whitespace-pre-wrap text-ink-secondary">
                                    {JSON.stringify(
                                      Object.fromEntries(
                                        conflict.differingFields.map((f) => [
                                          f,
                                          conflict.localRecord[f] ?? null,
                                        ]),
                                      ),
                                      null,
                                      2,
                                    )}
                                  </pre>
                                </div>
                                <div className="rounded-lg bg-surface-subtle/60 p-2">
                                  <span className="block font-medium text-ink-primary">
                                    บนคลาวด์ (Firestore)
                                  </span>
                                  <pre className="mt-1 max-h-24 overflow-auto font-mono text-[11px] whitespace-pre-wrap text-ink-secondary">
                                    {JSON.stringify(
                                      Object.fromEntries(
                                        conflict.differingFields.map((f) => [
                                          f,
                                          conflict.remoteRecord[f] ?? null,
                                        ]),
                                      ),
                                      null,
                                      2,
                                    )}
                                  </pre>
                                </div>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-xs leading-relaxed text-ink-secondary">
                          {preview.totalNewUploads === 0
                            ? 'ข้อมูลทั้งหมดในเครื่องตรงกับข้อมูลบน Firestore แล้ว สามารถกดเพื่อตรวจสอบยืนยันซ้ำอย่างปลอดภัย'
                            : `พร้อมคัดลอกข้อมูลใหม่ ${preview.totalNewUploads} รายการไปยังบัญชี Google ของคุณโดยไม่ลบหรือแก้ข้อมูลในเครื่อง`}
                        </p>

                        <button
                          type="button"
                          disabled={isMigrating || isPreviewLoading}
                          onClick={() => setConfirmMode('initial')}
                          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-accent-hover disabled:opacity-60"
                        >
                          <CloudUpload className="h-4 w-4" aria-hidden="true" />
                          <span>
                            {preview.totalNewUploads === 0
                              ? 'ยืนยันและตรวจความครบถ้วนบนคลาวด์'
                              : `เริ่มย้ายข้อมูลขึ้นคลาวด์ (${preview.totalNewUploads} รายการ)`}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            ) : null}
          </>
        )}
      </div>

      <ConfirmDialog
        isOpen={confirmMode !== null}
        onClose={() => setConfirmMode(null)}
        onConfirm={handleConfirmExecute}
        tone="accent"
        title={
          confirmMode === 'resume'
            ? 'ยืนยันการดำเนินการย้ายข้อมูลต่อ'
            : 'ยืนยันการย้ายข้อมูลเริ่มต้นขึ้นคลาวด์'
        }
        description={
          confirmMode === 'resume'
            ? `ต้องการตรวจสอบข้อมูลล่าสุดและคัดลอกเฉพาะรายการที่ยังไม่ถูกอัปโหลดไปยังบัญชี ${user?.email ?? ''} ใช่หรือไม่? (ข้อมูลในเครื่องยังคงอยู่ครบถ้วนและไม่เขียนทับข้อมูลที่ขัดแย้ง)`
            : `ต้องการคัดลอกข้อมูลจากเครื่องไปยัง Firestore ของบัญชี ${user?.email ?? ''} จำนวนที่จะอัปโหลดใหม่ ${preview?.totalNewUploads ?? 0} รายการใช่หรือไม่? (ข้อมูลในเครื่องจะไม่ถูกลบหรือแก้ไข)`
        }
        confirmLabel={
          confirmMode === 'resume' ? 'ดำเนินการต่อ' : 'ยืนยันเริ่มย้ายข้อมูล'
        }
      />
    </SurfaceCard>
  );
}
