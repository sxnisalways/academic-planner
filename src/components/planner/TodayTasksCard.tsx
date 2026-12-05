import { CheckCircle2, Clock } from 'lucide-react';
import type { CalendarEra, ISODateString, Task } from '@/types';
import { formatThaiDate } from '@/utils';
import { Badge, EmptyState, SurfaceCard } from '@/components/ui';

export interface TodayTasksCardProps {
  todayIso: ISODateString;
  tasks: Task[];
  era: CalendarEra;
}

export function TodayTasksCard({ todayIso, tasks, era }: TodayTasksCardProps) {
  const shortDate = formatThaiDate(todayIso, { style: 'short', era });

  return (
    <SurfaceCard
      padding="md"
      aria-labelledby="today-tasks-heading"
      className="flex h-full flex-col"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="today-tasks-heading"
              className="text-base font-semibold text-ink-primary"
            >
              งานวันนี้
            </h2>
            <p className="text-xs text-ink-muted">{shortDate}</p>
          </div>
        </div>

        <Badge tone={tasks.length > 0 ? 'accent' : 'neutral'}>
          {tasks.length} งาน
        </Badge>
      </div>

      <div className="mt-5 flex-1">
        {tasks.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 className="h-5 w-5" aria-hidden="true" />}
            title="ยังไม่มีงานที่กำหนดสำหรับวันนี้"
            description="พื้นที่นี้เชื่อมต่อกับ IndexedDB แล้ว เมื่อเริ่มเพิ่มการบ้านหรืองานที่ต้องทำในเฟสถัดไป รายการสำหรับวันนี้จะแสดงขึ้นโดยอัตโนมัติ"
          />
        ) : (
          <ul className="space-y-2.5">
            {tasks.map((task) => (
              <li
                key={task.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface-subtle/50 px-3.5 py-3"
              >
                <span className="truncate text-sm font-medium text-ink-primary">
                  {task.title}
                </span>
                {task.dueTime ? (
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs text-ink-muted">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    {task.dueTime}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </SurfaceCard>
  );
}
