import { HardDrive, Sparkles } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useSync } from '@/hooks';
import type { CalendarEra, DatabaseStatus, ISODateString } from '@/types';
import { cn, formatThaiDate, NAV_ITEMS } from '@/utils';
import { NavIcon } from './NavIcon';

export interface SidebarNavProps {
  todayIso: ISODateString;
  era: CalendarEra;
  dbStatus: DatabaseStatus;
}

export function SidebarNav({ todayIso, era, dbStatus }: SidebarNavProps) {
  const shortDate = formatThaiDate(todayIso, { style: 'short', era });
  const { enabled, status, pendingOutboxCount, conflicts } = useSync();

  const syncSummary = (() => {
    if (!enabled) {
      return null;
    }
    switch (status) {
      case 'syncing':
        return { dotClass: 'bg-accent animate-pulse', label: 'กำลังซิงก์คลาวด์...' };
      case 'conflict':
        return {
          dotClass: 'bg-amber-500',
          label: `ซิงก์: ขัดแย้ง ${conflicts.length} รายการ`,
        };
      case 'offline_pending':
        return {
          dotClass: 'bg-amber-500',
          label:
            pendingOutboxCount > 0
              ? `ออฟไลน์ · รอซิงก์ ${pendingOutboxCount}`
              : 'ออฟไลน์ (พร้อมทำงาน)',
        };
      case 'error':
        return { dotClass: 'bg-rose-500', label: 'ซิงก์ขัดข้อง · ตรวจสอบ' };
      case 'synced':
        return { dotClass: 'bg-emerald-600', label: 'ซิงก์ข้ามอุปกรณ์แล้ว' };
      default:
        return { dotClass: 'bg-accent', label: 'ซิงก์ข้ามอุปกรณ์เปิดอยู่' };
    }
  })();

  return (
    <aside
      aria-label="เมนูหลัก"
      className="hidden shrink-0 border-r border-border-subtle bg-surface-subtle/80 md:flex md:w-[88px] md:flex-col lg:w-64"
    >
      {/* Brand Lockup */}
      <div className="flex items-center gap-3 px-3 pt-6 pb-5 lg:px-5">
        <div className="mx-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-white shadow-xs lg:mx-0">
          <Sparkles className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="hidden min-w-0 lg:block">
          <p className="truncate text-sm font-semibold tracking-tight text-ink-primary">
            แพลนเนอร์การเรียน
          </p>
          <p className="truncate text-xs text-ink-muted">Academic Planner</p>
        </div>
      </div>

      {/* Navigation Links (all 6 sections) */}
      <nav className="flex-1 space-y-1.5 px-2.5 lg:px-3">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.id}
            to={item.path}
            end={item.path === '/'}
            title={item.label}
            className={({ isActive }) =>
              cn(
                'group flex flex-col items-center justify-center gap-1 rounded-xl px-2 py-2.5 text-center transition-colors min-h-[56px] lg:min-h-[44px] lg:flex-row lg:justify-start lg:gap-3 lg:px-3.5 lg:text-left',
                isActive
                  ? 'bg-accent-soft font-medium text-accent'
                  : 'text-ink-secondary hover:bg-surface-muted/70 hover:text-ink-primary',
              )
            }
          >
            {({ isActive }) => (
              <>
                <NavIcon
                  routeId={item.id}
                  className={cn(
                    'h-5 w-5 shrink-0 transition-colors',
                    isActive
                      ? 'text-accent'
                      : 'text-ink-muted group-hover:text-ink-primary',
                  )}
                />
                <span className="text-[11px] leading-tight lg:hidden">
                  {item.shortLabel}
                </span>
                <span className="hidden truncate text-sm lg:inline">
                  {item.label}
                </span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Local-First Status Footer (Desktop) */}
      <div className="hidden p-3.5 lg:block">
        <div className="rounded-xl border border-border-subtle bg-surface/90 p-3.5">
          <div className="flex items-center gap-2 text-xs font-medium text-ink-primary">
            <HardDrive
              className="h-3.5 w-3.5 shrink-0 text-accent"
              aria-hidden="true"
            />
            <span>
              {dbStatus.state === 'ready'
                ? 'บันทึกในเครื่องอัตโนมัติ'
                : dbStatus.state === 'initializing'
                  ? 'กำลังเตรียมฐานข้อมูล...'
                  : 'ฐานข้อมูลขัดข้อง'}
            </span>
          </div>
          <p className="mt-1 text-xs text-ink-muted">
            {shortDate} · Asia/Bangkok
          </p>
          {syncSummary ? (
            <NavLink
              to="/settings"
              className="mt-2 flex items-center gap-1.5 border-t border-border-subtle pt-2 text-[11px] font-medium text-ink-secondary hover:text-ink-primary"
            >
              <span
                className={cn('h-2 w-2 shrink-0 rounded-full', syncSummary.dotClass)}
                aria-hidden="true"
              />
              <span className="truncate">{syncSummary.label}</span>
            </NavLink>
          ) : null}
        </div>
      </div>
    </aside>
  );
}
