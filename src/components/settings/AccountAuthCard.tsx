import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudOff,
  Info,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import { Badge, SurfaceCard } from '@/components/ui';
import { useAuth } from '@/hooks';
import { cn } from '@/utils';

function GoogleMark() {
  return (
    <svg
      className="h-4 w-4 shrink-0"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function getHeaderBadgeProps(
  status: ReturnType<typeof useAuth>['status'],
  errorKind?: string,
): { tone: 'neutral' | 'accent' | 'rose' | 'butter'; label: string } {
  switch (status) {
    case 'checking':
      return { tone: 'neutral', label: 'กำลังตรวจสอบ...' };
    case 'signed_in':
      return { tone: 'accent', label: 'เข้าสู่ระบบแล้ว' };
    case 'signed_out':
      return { tone: 'neutral', label: 'ยังไม่เข้าสู่ระบบ' };
    case 'error':
      return {
        tone: 'rose',
        label: errorKind === 'network' ? 'เชื่อมต่อไม่ได้ชั่วคราว' : 'เกิดข้อผิดพลาด',
      };
    case 'unconfigured':
      return { tone: 'butter', label: 'รอตั้งค่า Firebase' };
  }
}

export function AccountAuthCard() {
  const {
    user,
    status,
    isBusy,
    error,
    configInvalidReason,
    missingConfigKeys,
    showPopupFallback,
    signInWithGoogle,
    signInWithGooglePopup,
    signOut,
    retryAuthCheck,
    clearError,
  } = useAuth();

  const [avatarLoadFailed, setAvatarLoadFailed] = useState(false);

  useEffect(() => {
    setAvatarLoadFailed(false);
  }, [user?.photoURL]);

  const badgeProps = getHeaderBadgeProps(status, error?.kind);
  const displayName = user?.displayName?.trim() || 'ผู้ใช้บัญชี Google';
  const email = user?.email?.trim() || 'ไม่พบข้อมูลอีเมล';
  const avatarInitial = (user?.displayName?.trim() || user?.email?.trim() || 'G')
    .charAt(0)
    .toUpperCase();
  const hasAvatarImage = Boolean(user?.photoURL) && !avatarLoadFailed;

  return (
    <SurfaceCard padding="lg" aria-labelledby="account-auth-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="account-auth-heading"
              className="text-base font-semibold text-ink-primary"
            >
              บัญชี Google และการเตรียมซิงก์ข้อมูล
            </h2>
            <p className="text-xs text-ink-muted">
              เชื่อมต่อบัญชีเพื่อเตรียมความพร้อมสำหรับซิงก์ข้ามอุปกรณ์ในอนาคต
            </p>
          </div>
        </div>
        <Badge tone={badgeProps.tone}>{badgeProps.label}</Badge>
      </div>

      <div className="mt-5 space-y-4">
        {status === 'checking' ? (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-col gap-2 rounded-2xl border border-border-subtle bg-surface-subtle/50 p-4"
          >
            <div className="flex items-center gap-2.5 text-sm font-medium text-ink-primary">
              <Loader2 className="h-4 w-4 animate-spin text-accent" aria-hidden="true" />
              <span>กำลังตรวจสอบสถานะบัญชี Google...</span>
            </div>
            <p className="text-xs leading-relaxed text-ink-muted">
              คุณสามารถใช้งานรายการงาน รายวิชา ปฏิทิน และข้อมูลทั้งหมดในเครื่องได้ตามปกติ
            </p>
          </div>
        ) : null}

        {status === 'signed_in' && user ? (
          <>
            <div className="flex flex-col gap-4 rounded-2xl border border-border-subtle bg-surface-subtle/40 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3.5">
                {hasAvatarImage && user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={`รูปโปรไฟล์ของ ${displayName}`}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarLoadFailed(true)}
                    className="h-12 w-12 shrink-0 rounded-full border border-border object-cover"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-accent/25 bg-accent-soft text-base font-semibold text-accent"
                  >
                    {avatarInitial}
                  </div>
                )}

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-semibold text-ink-primary">
                      {displayName}
                    </p>
                    <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      <span>เชื่อมต่อแล้ว</span>
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-ink-secondary">
                    {email}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => void signOut()}
                className="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-medium text-ink-primary transition-colors hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
              >
                {isBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin text-accent" aria-hidden="true" />
                ) : (
                  <LogOut className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
                )}
                <span>{isBusy ? 'กำลังออกจากระบบ...' : 'ออกจากระบบ'}</span>
              </button>
            </div>

            {error ? (
              <div
                role="alert"
                className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/75 px-4 py-3 text-xs text-rose-800"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{error.message}</span>
                </div>
                <button
                  type="button"
                  onClick={clearError}
                  className="shrink-0 font-medium underline underline-offset-2 hover:text-rose-900"
                >
                  ปิด
                </button>
              </div>
            ) : null}

            <div className="flex items-start gap-2.5 rounded-xl border border-border-subtle bg-surface-subtle/45 px-4 py-3 text-xs leading-relaxed text-ink-secondary">
              <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <div>
                <p className="font-medium text-ink-primary">
                  การซิงก์ข้อมูลบนคลาวด์ยังไม่เปิดใช้งานในระยะนี้
                </p>
                <p className="mt-0.5 text-ink-muted">
                  ข้อมูลงาน รายวิชา โปรเจกต์ และการตั้งค่าทั้งหมดยังคงจัดเก็บในเครื่องของคุณ (IndexedDB)
                  เท่านั้น และจะไม่มีการลบหรือเปลี่ยนแปลงเมื่อออกจากระบบ
                </p>
              </div>
            </div>
          </>
        ) : null}

        {status === 'signed_out' ? (
          <>
            <div className="rounded-2xl border border-border-subtle bg-surface-subtle/40 p-4">
              <p className="text-sm font-medium text-ink-primary">
                เตรียมบัญชี Google สำหรับการซิงก์ข้อมูลข้ามอุปกรณ์ในอนาคต
              </p>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                ข้อมูลเดิม งาน รายวิชา และโปรเจกต์ทั้งหมดของคุณยังคงจัดเก็บอยู่ในเครื่องนี้
                (IndexedDB) และจะไม่ถูกอัปโหลดขึ้นคลาวด์ในระยะนี้
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void signInWithGoogle()}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2.5 rounded-xl border border-border bg-surface px-4 text-sm font-medium text-ink-primary shadow-xs transition-colors hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin text-accent" aria-hidden="true" />
                  ) : (
                    <GoogleMark />
                  )}
                  <span>
                    {isBusy
                      ? 'กำลังเปิดหน้าเข้าสู่ระบบ Google...'
                      : 'เข้าสู่ระบบด้วย Google'}
                  </span>
                </button>

                {showPopupFallback ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void signInWithGooglePopup()}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border-subtle bg-surface-subtle px-4 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink-primary disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    ลองผ่านหน้าต่างป๊อปอัป (สำรอง)
                  </button>
                ) : null}
              </div>
            </div>

            {error ? (
              <div
                role="status"
                className="flex items-start justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 text-xs text-ink-secondary"
              >
                <div className="flex items-start gap-2">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                  <span>{error.message}</span>
                </div>
                <button
                  type="button"
                  onClick={clearError}
                  className="shrink-0 font-medium text-accent underline underline-offset-2"
                >
                  รับทราบ
                </button>
              </div>
            ) : null}
          </>
        ) : null}

        {status === 'error' ? (
          <div className="space-y-3 rounded-2xl border border-rose-200 bg-rose-50/70 p-4">
            <div className="flex items-start gap-2.5 text-rose-800">
              {error?.kind === 'network' ? (
                <WifiOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <div className="space-y-1 text-xs leading-relaxed">
                <p className="text-sm font-semibold">
                  {error?.kind === 'network'
                    ? 'ไม่สามารถตรวจสอบสถานะบัญชีได้ชั่วคราว'
                    : 'เกิดข้อผิดพลาดในการเชื่อมต่อบัญชี Google'}
                </p>
                <p>
                  {error?.message ??
                    'ไม่สามารถตรวจสอบสถานะบัญชีได้ในขณะนี้ กรุณาลองใหม่อีกครั้งเมื่อเครือข่ายพร้อม'}
                </p>
                <p className="text-rose-700/90">
                  ข้อมูลทั้งหมดในเครื่อง (IndexedDB) ยังคงปลอดภัยและใช้งานทุกหน้าได้ตามปกติ
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void retryAuthCheck()}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 text-xs font-medium text-ink-primary transition-colors hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
              >
                {isBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin text-accent" aria-hidden="true" />
                ) : (
                  <RefreshCw className="h-4 w-4 text-accent" aria-hidden="true" />
                )}
                <span>ตรวจสอบสถานะอีกครั้ง</span>
              </button>

              {error?.kind !== 'not_configured' && error?.kind !== 'invalid_config' ? (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void signInWithGoogle()}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2.5 rounded-xl border border-border bg-surface px-4 text-xs font-medium text-ink-primary transition-colors hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
                >
                  <GoogleMark />
                  <span>เข้าสู่ระบบด้วย Google</span>
                </button>
              ) : null}

              {showPopupFallback ? (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void signInWithGooglePopup()}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border-subtle bg-surface px-4 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-60"
                >
                  ลองผ่านหน้าต่างป๊อปอัป (สำรอง)
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {status === 'unconfigured' ? (
          <div className="space-y-3 rounded-2xl border border-border-subtle bg-surface-subtle/50 p-4">
            <div className="flex items-start gap-2.5">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <div className="space-y-1.5 text-xs leading-relaxed text-ink-secondary">
                <p className="text-sm font-medium text-ink-primary">
                  การตั้งค่า Firebase Web Configuration ยังไม่สมบูรณ์
                </p>
                <p>
                  คุณยังสามารถใช้งาน Academic Planner และข้อมูลทั้งหมดในเครื่อง (IndexedDB)
                  ได้ครบถ้วนโดยไม่ต้องเข้าสู่ระบบ
                </p>
                {configInvalidReason ? (
                  <p className="font-medium text-rose-700">{configInvalidReason}</p>
                ) : missingConfigKeys.length > 0 ? (
                  <p className="text-ink-muted">
                    กรุณาตรวจสอบการกำหนดค่าของโปรเจกต์{' '}
                    <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-[11px] text-ink-primary">
                      planner-a9922
                    </code>{' '}
                    ใน{' '}
                    <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-[11px] text-ink-primary">
                      src/firebase/config.ts
                    </code>
                  </p>
                ) : null}
              </div>
            </div>

            <button
              type="button"
              disabled
              aria-disabled="true"
              className={cn(
                'inline-flex min-h-[44px] items-center justify-center gap-2.5 rounded-xl border border-border bg-surface px-4 text-sm font-medium text-ink-muted opacity-60 cursor-not-allowed',
              )}
            >
              <GoogleMark />
              <span>เข้าสู่ระบบด้วย Google</span>
            </button>
          </div>
        ) : null}
      </div>
    </SurfaceCard>
  );
}
