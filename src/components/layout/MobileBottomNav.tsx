import { NavLink } from 'react-router-dom';
import { cn, NAV_ITEMS } from '@/utils';
import { NavIcon } from './NavIcon';

const MOBILE_TAB_ITEMS = NAV_ITEMS.filter((item) => item.showInMobileTabs);

export function MobileBottomNav() {
  return (
    <nav
      aria-label="แถบนำทางล่าง"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border-subtle bg-surface/95 shadow-[var(--shadow-nav)] backdrop-blur-md md:hidden"
      style={{ paddingBottom: 'var(--safe-bottom)' }}
    >
      <div className="grid grid-cols-5 px-1.5 py-1">
        {MOBILE_TAB_ITEMS.map((item) => (
          <NavLink
            key={item.id}
            to={item.path}
            end={item.path === '/'}
            className={({ isActive }) =>
              cn(
                'flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[11px] transition-colors',
                isActive
                  ? 'bg-accent-soft/80 font-medium text-accent'
                  : 'text-ink-muted hover:text-ink-primary',
              )
            }
          >
            {({ isActive }) => (
              <>
                <NavIcon
                  routeId={item.id}
                  className={cn(
                    'h-[18px] w-[18px]',
                    isActive ? 'text-accent' : 'text-ink-muted',
                  )}
                />
                <span className="truncate">{item.shortLabel}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
