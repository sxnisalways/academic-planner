import type { ISODateString, Milestone, Task } from '@/types';
import {
  cn,
  getCalendarDayEntries,
  THAI_WEEKDAYS_SHORT,
  type CalendarDayCell,
} from '@/utils';

export interface CalendarMonthViewProps {
  cells: CalendarDayCell[];
  selectedDateIso: ISODateString;
  onSelectDate: (isoDate: ISODateString) => void;
  tasks: Task[];
  milestones: Milestone[];
}

function getScheduledChipPrefix(task: Task): string {
  switch (task.category) {
    case 'exam':
      return 'สอบ';
    case 'lab':
      return 'แล็บ';
    case 'class_activity':
      return 'กิจกรรม';
    default:
      return 'ทำ';
  }
}

export function CalendarMonthView({
  cells,
  selectedDateIso,
  onSelectDate,
  tasks,
  milestones,
}: CalendarMonthViewProps) {
  return (
    <div>
      {/* Weekday header (Monday first) */}
      <div className="grid grid-cols-7 gap-1 pb-2 text-center sm:gap-1.5">
        {THAI_WEEKDAYS_SHORT.map((label, idx) => (
          <div
            key={label}
            className={cn(
              'text-[11px] font-medium sm:text-xs',
              idx >= 5 ? 'text-ink-muted' : 'text-ink-secondary',
            )}
          >
            {label}
          </div>
        ))}
      </div>

      {/* Days Grid */}
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {cells.map((cell) => {
          const entries = getCalendarDayEntries(
            cell.isoDate,
            tasks,
            milestones,
          );
          const isSelected = cell.isoDate === selectedDateIso;
          const hasScheduled =
            entries.scheduledTasks.length + entries.bothDateTasks.length > 0;
          const hasDeadlines =
            entries.deadlineTasks.length + entries.bothDateTasks.length > 0;
          const totalMilestones = entries.milestones.length;

          return (
            <button
              key={cell.isoDate}
              type="button"
              onClick={() => onSelectDate(cell.isoDate)}
              aria-pressed={isSelected}
              aria-label={`วันที่ ${cell.dayOfMonth}`}
              className={cn(
                'flex min-h-[58px] flex-col items-center justify-between rounded-xl border p-1.5 text-left transition-all sm:min-h-[88px] sm:items-stretch sm:p-2',
                isSelected
                  ? 'border-accent bg-accent-soft/65 ring-2 ring-accent/20'
                  : cell.isToday
                    ? 'border-accent/40 bg-accent-soft/35'
                    : cell.isCurrentMonth
                      ? 'border-border-subtle bg-surface hover:border-border'
                      : 'border-transparent bg-surface-subtle/40 opacity-55 hover:opacity-80',
              )}
            >
              <div className="flex w-full items-center justify-center sm:justify-between">
                <span
                  className={cn(
                    'flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold sm:h-7 sm:w-7',
                    cell.isToday
                      ? 'bg-accent text-white'
                      : isSelected
                        ? 'text-accent'
                        : 'text-ink-primary',
                  )}
                >
                  {cell.dayOfMonth}
                </span>
              </div>

              {/* Mobile dots */}
              <div className="mt-1 flex flex-wrap items-center justify-center gap-1 sm:hidden">
                {hasScheduled ? (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-accent"
                    aria-hidden="true"
                  />
                ) : null}
                {hasDeadlines ? (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-[#ba7a61]"
                    aria-hidden="true"
                  />
                ) : null}
                {totalMilestones > 0 ? (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-[#7c6ca1]"
                    aria-hidden="true"
                  />
                ) : null}
              </div>

              {/* Desktop / iPad deduplicated compact indicators */}
              <div className="mt-1 hidden space-y-1 sm:block">
                {entries.uniqueTasks.slice(0, 2).map((item) => {
                  const isDone = item.task.status === 'done';
                  if (item.kind === 'deadline') {
                    return (
                      <div
                        key={`due-${item.task.id}`}
                        className={cn(
                          'truncate rounded-md bg-[#f9ece6] px-1.5 py-0.5 text-[10px] font-medium text-[#85513d]',
                          isDone && 'opacity-55 line-through',
                        )}
                        title={`กำหนดส่ง: ${item.task.title}`}
                      >
                        ส่ง: {item.task.title}
                      </div>
                    );
                  }
                  if (item.kind === 'both') {
                    return (
                      <div
                        key={`both-${item.task.id}`}
                        className={cn(
                          'truncate rounded-md border border-[#ba7a61]/30 bg-accent-soft px-1.5 py-0.5 text-[10px] font-medium text-accent',
                          isDone && 'opacity-55 line-through',
                        )}
                        title={`ทำและกำหนดส่งวันนี้: ${item.task.title}`}
                      >
                        ทำ+ส่ง: {item.task.title}
                      </div>
                    );
                  }
                  const prefix = getScheduledChipPrefix(item.task);
                  return (
                    <div
                      key={`sched-${item.task.id}`}
                      className={cn(
                        'truncate rounded-md bg-accent-soft px-1.5 py-0.5 text-[10px] font-medium text-accent',
                        isDone && 'opacity-55 line-through',
                      )}
                      title={`${prefix}: ${item.task.title}`}
                    >
                      {prefix}: {item.task.title}
                    </div>
                  );
                })}
                {totalMilestones > 0 ? (
                  <div className="truncate rounded-md bg-[#efebf7] px-1.5 py-0.5 text-[10px] font-medium text-[#5a4b78]">
                    ไมล์สโตน {totalMilestones}
                  </div>
                ) : null}
                {entries.uniqueTasks.length > 2 ? (
                  <p className="px-1 text-[10px] text-ink-muted">
                    +{entries.uniqueTasks.length - 2} อื่นๆ
                  </p>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
