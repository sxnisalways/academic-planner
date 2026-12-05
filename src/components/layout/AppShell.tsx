import type { ReactNode } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import type { CalendarEra, DatabaseStatus, ISODateString } from '@/types';
import { SurfaceCard } from '@/components/ui';
import { MobileBottomNav } from './MobileBottomNav';
import { MobileHeader } from './MobileHeader';
import { SidebarNav } from './SidebarNav';

export interface AppShellProps {
  children: ReactNode;
  todayIso: ISODateString;
  era: CalendarEra;
  dbStatus: DatabaseStatus;
}

export function AppShell({
  children,
  todayIso,
  era,
  dbStatus,
}: AppShellProps) {
  return (
    <div className="flex min-h-dvh bg-canvas text-ink-primary">
      <SidebarNav todayIso={todayIso} era={era} dbStatus={dbStatus} />

      <div className="flex min-w-0 flex-1 flex-col">
        <MobileHeader todayIso={todayIso} era={era} />

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6 pb-28 sm:px-6 md:pb-12 lg:px-10 lg:py-8">
          {dbStatus.state === 'initializing' ? (
            <SurfaceCard padding="lg" className="my-4">
              <div className="flex items-center gap-3 text-sm text-ink-secondary">
                <Loader2
                  className="h-5 w-5 animate-spin text-accent"
                  aria-hidden="true"
                />
                <span>กำลังเริ่มต้นฐานข้อมูลในเครื่อง (IndexedDB)...</span>
              </div>
            </SurfaceCard>
          ) : dbStatus.state === 'error' ? (
            <SurfaceCard padding="lg" className="my-4 border-rose-200">
              <div className="flex items-start gap-3">
                <AlertTriangle
                  className="mt-0.5 h-5 w-5 shrink-0 text-rose-600"
                  aria-hidden="true"
                />
                <div>
                  <h2 className="text-sm font-semibold text-ink-primary">
                    ไม่สามารถเปิดฐานข้อมูล IndexedDB ได้
                  </h2>
                  <p className="mt-1 text-sm text-ink-secondary">
                    {dbStatus.error ??
                      'กรุณาตรวจสอบการตั้งค่าการจัดเก็บข้อมูลของเบราว์เซอร์แล้วลองใหม่อีกครั้ง'}
                  </p>
                </div>
              </div>
            </SurfaceCard>
          ) : (
            children
          )}
        </main>
      </div>

      <MobileBottomNav />
    </div>
  );
}
