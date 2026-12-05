import { HardDrive, Sparkles } from 'lucide-react';
import { NavLink } from 'react-router-dom';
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
        </div>
      </div>
    </aside>
  );
}
