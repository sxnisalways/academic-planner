import { CalendarRange } from 'lucide-react';
import type { CalendarEra, Task } from '@/types';
import { cn, formatWeekRangeThai, type WeekRangeInfo } from '@/utils';
import { Badge, SurfaceCard } from '@/components/ui';

export interface WeeklyOverviewCardProps {
  week: WeekRangeInfo;
  weekTasks: Task[];
  era: CalendarEra;
}

export function WeeklyOverviewCard({
  week,
  weekTasks,
  era,
}: WeeklyOverviewCardProps) {
  const countByDate = new Map<string, number>();
  for (const task of weekTasks) {
    if (!task.dueDate) {
      continue;
    }
    countByDate.set(task.dueDate, (countByDate.get(task.dueDate) ?? 0) + 1);
  }

  const weekRangeLabel = formatWeekRangeThai(week.start, week.end, era);

  return (
    <SurfaceCard padding="md" aria-labelledby="weekly-overview-heading">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <CalendarRange className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="weekly-overview-heading"
              className="text-base font-semibold text-ink-primary"
            >
              ภาพรวมรายสัปดาห์
            </h2>
            <p className="text-xs text-ink-muted">เริ่มต้นวันจันทร์ – อาทิตย์</p>
          </div>
        </div>

        <Badge tone="neutral">{weekRangeLabel}</Badge>
      </div>

      <div className="mt-5 grid grid-cols-7 gap-1.5 sm:gap-2.5">
        {week.days.map((day) => {
          const taskCount = countByDate.get(day.isoDate) ?? 0;

          return (
            <div
              key={day.isoDate}
              className={cn(
                'flex flex-col items-center justify-between rounded-xl border px-1 py-2.5 text-center transition-colors sm:px-2 sm:py-3',
                day.isToday
                  ? 'border-accent/25 bg-accent-soft/55'
                  : day.isWeekend
                    ? 'border-border-subtle bg-surface-subtle/75'
                    : 'border-border-subtle bg-surface-subtle/40',
              )}
            >
              <span
                className={cn(
                  'text-[11px] font-medium sm:text-xs',
                  day.isToday ? 'text-accent' : 'text-ink-muted',
                )}
              >
                {day.shortWeekday}
              </span>

              <span
                className={cn(
                  'mt-1.5 flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold sm:h-9 sm:w-9',
                  day.isToday
                    ? 'bg-accent text-white shadow-xs'
                    : 'text-ink-primary',
                )}
              >
                {day.dayOfMonth}
              </span>

              <span
                className={cn(
                  'mt-1.5 text-[11px] tabular-nums',
                  taskCount > 0 ? 'font-medium text-accent' : 'text-ink-muted',
                )}
                aria-label={
                  taskCount > 0
                    ? `${day.fullWeekday} มี ${taskCount} งาน`
                    : `${day.fullWeekday} ไม่มีงาน`
                }
              >
                {taskCount > 0 ? `${taskCount} งาน` : '—'}
              </span>
            </div>
          );
        })}
      </div>
    </SurfaceCard>
  );
}
