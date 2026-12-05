import { CalendarRange, ChevronLeft, ChevronRight } from 'lucide-react';
import type { CalendarEra, ISODateString, Task } from '@/types';
import {
  cn,
  formatWeekRangeThai,
  getActiveTaskCountForDate,
  type WeekRangeInfo,
} from '@/utils';
import { Badge, SurfaceCard } from '@/components/ui';

export interface WeeklyOverviewCardProps {
  week: WeekRangeInfo;
  tasks: Task[];
  selectedDateIso: ISODateString;
  onSelectDate: (isoDate: ISODateString) => void;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  onResetCurrentWeek: () => void;
  isCurrentWeek: boolean;
  era: CalendarEra;
}

export function WeeklyOverviewCard({
  week,
  tasks,
  selectedDateIso,
  onSelectDate,
  onPrevWeek,
  onNextWeek,
  onResetCurrentWeek,
  isCurrentWeek,
  era,
}: WeeklyOverviewCardProps) {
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

        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="neutral">{weekRangeLabel}</Badge>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onPrevWeek}
              aria-label="สัปดาห์ก่อนหน้า"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border-subtle bg-surface-subtle text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink-primary"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            {!isCurrentWeek ? (
              <button
                type="button"
                onClick={onResetCurrentWeek}
                className="inline-flex h-9 items-center rounded-xl border border-border-subtle bg-surface-subtle px-2.5 text-xs font-medium text-accent transition-colors hover:bg-accent-soft"
              >
                สัปดาห์นี้
              </button>
            ) : null}
            <button
              type="button"
              onClick={onNextWeek}
              aria-label="สัปดาห์ถัดไป"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border-subtle bg-surface-subtle text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink-primary"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-7 gap-1.5 sm:gap-2.5">
        {week.days.map((day) => {
          const taskCount = getActiveTaskCountForDate(tasks, day.isoDate);
          const isSelected = day.isoDate === selectedDateIso;

          return (
            <button
              key={day.isoDate}
              type="button"
              onClick={() => onSelectDate(day.isoDate)}
              aria-pressed={isSelected}
              aria-label={
                taskCount > 0
                  ? `${day.fullWeekday} วันที่ ${day.dayOfMonth} มี ${taskCount} งาน`
                  : `${day.fullWeekday} วันที่ ${day.dayOfMonth} ไม่มีงาน`
              }
              className={cn(
                'flex flex-col items-center justify-between rounded-xl border px-1 py-2.5 text-center transition-all sm:px-2 sm:py-3',
                isSelected
                  ? 'border-accent bg-accent-soft/70 ring-2 ring-accent/20'
                  : day.isToday
                    ? 'border-accent/35 bg-accent-soft/45 hover:bg-accent-soft/65'
                    : day.isWeekend
                      ? 'border-border-subtle bg-surface-subtle/75 hover:border-border'
                      : 'border-border-subtle bg-surface-subtle/40 hover:border-border',
              )}
            >
              <span
                className={cn(
                  'text-[11px] font-medium sm:text-xs',
                  day.isToday || isSelected ? 'text-accent' : 'text-ink-muted',
                )}
              >
                {day.shortWeekday}
              </span>

              <span
                className={cn(
                  'mt-1.5 flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold sm:h-9 sm:w-9',
                  day.isToday
                    ? 'bg-accent text-white shadow-xs'
                    : isSelected
                      ? 'bg-surface text-accent ring-1 ring-accent/40'
                      : 'text-ink-primary',
                )}
              >
                {day.dayOfMonth}
              </span>

              <span
                className={cn(
                  'mt-1.5 flex items-center justify-center gap-1 text-[11px] tabular-nums',
                  taskCount > 0 ? 'font-medium text-accent' : 'text-ink-muted',
                )}
              >
                {taskCount > 0 ? (
                  <>
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-accent sm:hidden"
                      aria-hidden="true"
                    />
                    <span className="sm:hidden">{taskCount}</span>
                    <span className="hidden sm:inline">{taskCount} งาน</span>
                  </>
                ) : (
                  '—'
                )}
              </span>
            </button>
          );
        })}
      </div>
    </SurfaceCard>
  );
}
