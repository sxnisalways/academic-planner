import { Settings } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import { useSync } from '@/hooks';
import type { CalendarEra, ISODateString } from '@/types';
import { cn, formatThaiDate, getNavItemByPath } from '@/utils';

export interface MobileHeaderProps {
  todayIso: ISODateString;
  era: CalendarEra;
}

export function MobileHeader({ todayIso, era }: MobileHeaderProps) {
  const { pathname } = useLocation();
  const activeItem = getNavItemByPath(pathname);
  const shortDate = formatThaiDate(todayIso, { style: 'short', era });
  const { enabled, status } = useSync();

  const dotClass = !enabled
    ? null
    : status === 'syncing'
      ? 'bg-accent animate-pulse'
      : status === 'conflict' || status === 'offline_pending'
        ? 'bg-amber-500'
        : status === 'error'
          ? 'bg-rose-500'
          : 'bg-emerald-600';

  return (
    <header
      className="sticky top-0 z-20 border-b border-border-subtle bg-canvas/90 backdrop-blur-md md:hidden"
      style={{ paddingTop: 'var(--safe-top)' }}
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-base font-semibold text-ink-primary">
            {activeItem.label}
          </p>
          <p className="truncate text-xs text-ink-muted">
            {shortDate} · Asia/Bangkok
          </p>
        </div>

        <NavLink
          to="/settings"
          aria-label="ตั้งค่าและสำรองข้อมูล"
          className={({ isActive }) =>
            cn(
              'inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors',
              isActive
                ? 'border-accent/25 bg-accent-soft text-accent'
                : 'border-border-subtle bg-surface text-ink-secondary hover:text-ink-primary',
            )
          }
        >
          {dotClass ? (
            <span
              className={cn('h-2 w-2 shrink-0 rounded-full', dotClass)}
              aria-hidden="true"
            />
          ) : null}
          <Settings className="h-4 w-4" aria-hidden="true" />
          <span>ตั้งค่า</span>
        </NavLink>
      </div>
    </header>
  );
}
