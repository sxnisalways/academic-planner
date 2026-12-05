import { CalendarClock, FolderKanban } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { CalendarEra, Subject, Task } from '@/types';
import {
  cn,
  formatThaiDate,
  PASTEL_PALETTE,
  type PlannerDeadlineItem,
} from '@/utils';
import { Badge, EmptyState, SurfaceCard } from '@/components/ui';

export interface UpcomingDeadlinesCardProps {
  items: PlannerDeadlineItem[];
  subjectById: Map<string, Subject>;
  era: CalendarEra;
  onOpenTaskDetail: (task: Task) => void;
}

const BUCKET_META: Record<
  PlannerDeadlineItem['bucket'],
  { label: string; tone: 'rose' | 'peach' | 'butter' | 'neutral' }
> = {
  overdue: { label: 'เลยกำหนด', tone: 'rose' },
  due_today: { label: 'ส่งวันนี้', tone: 'peach' },
  due_soon: { label: 'ใกล้ถึงกำหนด', tone: 'butter' },
  future: { label: 'กำหนดส่งถัดไป', tone: 'neutral' },
};

export function UpcomingDeadlinesCard({
  items,
  subjectById,
  era,
  onOpenTaskDetail,
}: UpcomingDeadlinesCardProps) {
  return (
    <SurfaceCard
      padding="md"
      aria-labelledby="upcoming-deadlines-heading"
      className="flex h-full flex-col"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <CalendarClock className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="upcoming-deadlines-heading"
              className="text-base font-semibold text-ink-primary"
            >
              กำหนดส่งที่ใกล้ถึง
            </h2>
            <p className="text-xs text-ink-muted">
              เรียงตามวันครบกำหนด (พ.ศ.)
            </p>
          </div>
        </div>

        <Badge tone={items.length > 0 ? 'accent' : 'neutral'}>
          {items.length} รายการ
        </Badge>
      </div>

      <div className="mt-5 flex-1">
        {items.length === 0 ? (
          <EmptyState
            icon={<CalendarClock className="h-5 w-5" aria-hidden="true" />}
            title="ยังไม่มีกำหนดส่งที่ใกล้ถึง"
            description="การบ้าน ชิ้นงาน และไมล์สโตนของโปรเจกต์ที่ใกล้ครบกำหนดจะถูกแสดงตามลำดับเวลาที่นี่"
          />
        ) : (
          <ul className="space-y-2.5">
            {items.map((entry) => {
              const meta = BUCKET_META[entry.bucket];
              const subject = entry.task?.subjectId
                ? subjectById.get(entry.task.subjectId)
                : undefined;
              const palette = subject
                ? PASTEL_PALETTE[subject.color] ?? PASTEL_PALETTE.sage
                : undefined;

              const rowClasses = cn(
                'flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors',
                entry.bucket === 'overdue'
                  ? 'border-rose-200 bg-rose-50/40 hover:bg-rose-50/70'
                  : 'border-border-subtle bg-surface-subtle/45 hover:border-border hover:bg-surface-subtle',
              );

              const content = (
                <>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        tone={meta.tone}
                        className="px-2 py-0.5 text-[11px]"
                      >
                        {meta.label}
                      </Badge>
                      {subject && palette ? (
                        <span
                          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
                          style={{
                            backgroundColor: palette.bg,
                            color: palette.text,
                          }}
                        >
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: palette.dot }}
                            aria-hidden="true"
                          />
                          {subject.code || subject.name}
                        </span>
                      ) : entry.kind === 'milestone' ? (
                        <Badge
                          tone="lavender"
                          className="px-2 py-0.5 text-[11px]"
                        >
                          <FolderKanban className="h-3 w-3" aria-hidden="true" />
                          ไมล์สโตน
                        </Badge>
                      ) : null}
                    </div>
                    <p className="mt-1 truncate text-sm font-medium text-ink-primary">
                      {entry.title}
                    </p>
                  </div>

                  <div className="shrink-0 text-right">
                    <p
                      className={cn(
                        'text-xs font-medium',
                        entry.bucket === 'overdue'
                          ? 'text-rose-700'
                          : 'text-ink-secondary',
                      )}
                    >
                      {formatThaiDate(entry.dueDate, { style: 'short', era })}
                    </p>
                    {entry.task?.dueTime ? (
                      <p className="text-[11px] text-ink-muted">
                        {entry.task.dueTime}
                      </p>
                    ) : null}
                  </div>
                </>
              );

              return (
                <li key={entry.id}>
                  {entry.kind === 'task' && entry.task ? (
                    <button
                      type="button"
                      onClick={() => onOpenTaskDetail(entry.task!)}
                      className={rowClasses}
                    >
                      {content}
                    </button>
                  ) : (
                    <Link
                      to={
                        entry.milestone
                          ? `/projects?project=${entry.milestone.projectId}`
                          : '/projects'
                      }
                      className={rowClasses}
                    >
                      {content}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </SurfaceCard>
  );
}
