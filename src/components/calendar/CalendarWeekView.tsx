import { Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { CalendarEra, ISODateString, Milestone, Task } from '@/types';
import {
  cn,
  formatThaiDate,
  getCalendarDayEntries,
  getTaskCategoryLabel,
  type WeekRangeInfo,
} from '@/utils';
import { Badge } from '@/components/ui';

export interface CalendarWeekViewProps {
  week: WeekRangeInfo;
  selectedDateIso: ISODateString;
  onSelectDate: (isoDate: ISODateString) => void;
  tasks: Task[];
  milestones: Milestone[];
  era: CalendarEra;
  onOpenTaskDetail: (task: Task) => void;
  onAddTaskForDate: (dateIso: ISODateString) => void;
}

export function CalendarWeekView({
  week,
  selectedDateIso,
  onSelectDate,
  tasks,
  milestones,
  era,
  onOpenTaskDetail,
  onAddTaskForDate,
}: CalendarWeekViewProps) {
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-7">
      {week.days.map((day) => {
        const entries = getCalendarDayEntries(day.isoDate, tasks, milestones);
        const isSelected = day.isoDate === selectedDateIso;

        return (
          <div
            key={day.isoDate}
            className={cn(
              'flex flex-col rounded-2xl border p-3 transition-colors',
              isSelected
                ? 'border-accent bg-accent-soft/35'
                : day.isToday
                  ? 'border-accent/40 bg-accent-soft/20'
                  : 'border-border-subtle bg-surface',
            )}
          >
            <div className="flex items-center justify-between gap-2 border-b border-border-subtle pb-2.5">
              <button
                type="button"
                onClick={() => onSelectDate(day.isoDate)}
                className="flex items-center gap-2 text-left"
              >
                <span
                  className={cn(
                    'flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold',
                    day.isToday
                      ? 'bg-accent text-white'
                      : 'bg-surface-subtle text-ink-primary',
                  )}
                >
                  {day.dayOfMonth}
                </span>
                <div>
                  <p className="text-xs font-semibold text-ink-primary">
                    {day.shortWeekday}
                  </p>
                  <p className="text-[11px] text-ink-muted lg:hidden">
                    {formatThaiDate(day.isoDate, { style: 'short', era })}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onAddTaskForDate(day.isoDate)}
                aria-label={`เพิ่มกิจกรรมหรือแผนทำใน${day.fullWeekday}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-subtle hover:text-accent"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-2.5 flex-1 space-y-1.5">
              {entries.uniqueTasks.length === 0 &&
              entries.milestones.length === 0 ? (
                <p className="py-3 text-center text-[11px] text-ink-muted">
                  ไม่มีรายการ
                </p>
              ) : (
                <>
                  {entries.uniqueTasks.map(({ task, kind }) => {
                    const isActivity =
                      task.category === 'exam' ||
                      task.category === 'lab' ||
                      task.category === 'class_activity';

                    if (kind === 'deadline') {
                      return (
                        <button
                          key={`due-${task.id}`}
                          type="button"
                          onClick={() => onOpenTaskDetail(task)}
                          className={cn(
                            'w-full rounded-lg border border-[#ba7a61]/25 bg-[#f9ece6] px-2.5 py-1.5 text-left text-xs transition-colors hover:opacity-90',
                            task.status === 'done' && 'opacity-60 line-through',
                          )}
                        >
                          <span className="block text-[10px] font-semibold text-[#85513d]">
                            ส่ง{task.dueTime ? ` · ${task.dueTime}` : ''}
                          </span>
                          <span className="line-clamp-2 font-medium text-ink-primary">
                            {task.title}
                          </span>
                        </button>
                      );
                    }

                    if (kind === 'both') {
                      return (
                        <button
                          key={`both-${task.id}`}
                          type="button"
                          onClick={() => onOpenTaskDetail(task)}
                          className={cn(
                            'w-full rounded-lg border border-[#ba7a61]/35 bg-accent-soft/75 px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-accent-soft',
                            task.status === 'done' && 'opacity-60 line-through',
                          )}
                        >
                          <span className="block text-[10px] font-semibold text-[#85513d]">
                            แผนทำ + ส่ง{task.dueTime ? ` · ${task.dueTime}` : ''}
                          </span>
                          <span className="line-clamp-2 font-medium text-ink-primary">
                            {task.title}
                          </span>
                        </button>
                      );
                    }

                    return (
                      <button
                        key={`sched-${task.id}`}
                        type="button"
                        onClick={() => onOpenTaskDetail(task)}
                        className={cn(
                          'w-full rounded-lg border border-accent/20 bg-accent-soft/65 px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-accent-soft',
                          task.status === 'done' && 'opacity-60 line-through',
                        )}
                      >
                        <span className="block text-[10px] font-semibold text-accent">
                          {isActivity ? getTaskCategoryLabel(task.category) : 'แผนทำ'}
                          {task.dueTime ? ` · ${task.dueTime}` : ''}
                        </span>
                        <span className="line-clamp-2 font-medium text-ink-primary">
                          {task.title}
                        </span>
                      </button>
                    );
                  })}

                  {entries.milestones.map((ms) => (
                    <Link
                      key={`ms-${ms.id}`}
                      to={`/projects?project=${ms.projectId}`}
                      className="block rounded-lg border border-[#7c6ca1]/25 bg-[#efebf7] px-2.5 py-1.5 text-xs transition-colors hover:opacity-90"
                    >
                      <Badge tone="lavender" className="px-1.5 py-0 text-[10px]">
                        ไมล์สโตน
                      </Badge>
                      <span className="mt-0.5 line-clamp-2 block font-medium text-ink-primary">
                        {ms.title}
                      </span>
                    </Link>
                  ))}
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
