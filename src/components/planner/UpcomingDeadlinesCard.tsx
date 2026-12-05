import { CalendarClock } from 'lucide-react';
import type { CalendarEra, Milestone, Task } from '@/types';
import { formatThaiDate } from '@/utils';
import { Badge, EmptyState, SurfaceCard } from '@/components/ui';

export interface UpcomingDeadlinesCardProps {
  tasks: Task[];
  milestones: Milestone[];
  era: CalendarEra;
}

interface DeadlineEntry {
  id: string;
  title: string;
  kindLabel: string;
  dueDate: string;
}

export function UpcomingDeadlinesCard({
  tasks,
  milestones,
  era,
}: UpcomingDeadlinesCardProps) {
  const entries: DeadlineEntry[] = [
    ...tasks
      .filter((task): task is Task & { dueDate: string } => Boolean(task.dueDate))
      .map((task) => ({
        id: `task-${task.id}`,
        title: task.title,
        kindLabel: 'งาน',
        dueDate: task.dueDate,
      })),
    ...milestones
      .filter(
        (milestone): milestone is Milestone & { dueDate: string } =>
          Boolean(milestone.dueDate),
      )
      .map((milestone) => ({
        id: `milestone-${milestone.id}`,
        title: milestone.title,
        kindLabel: 'ไมล์สโตน',
        dueDate: milestone.dueDate,
      })),
  ].sort((a, b) => a.dueDate.localeCompare(b.dueDate));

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

        <Badge tone={entries.length > 0 ? 'accent' : 'neutral'}>
          {entries.length} รายการ
        </Badge>
      </div>

      <div className="mt-5 flex-1">
        {entries.length === 0 ? (
          <EmptyState
            icon={<CalendarClock className="h-5 w-5" aria-hidden="true" />}
            title="ยังไม่มีกำหนดส่งที่ใกล้ถึง"
            description="การบ้าน ชิ้นงาน และไมล์สโตนของโปรเจกต์ที่ใกล้ครบกำหนดจะถูกแสดงตามลำดับเวลาที่นี่"
          />
        ) : (
          <ul className="space-y-2.5">
            {entries.map((entry) => (
              <li
                key={entry.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface-subtle/50 px-3.5 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink-primary">
                    {entry.title}
                  </p>
                  <p className="text-xs text-ink-muted">{entry.kindLabel}</p>
                </div>
                <Badge tone="neutral" className="shrink-0">
                  {formatThaiDate(entry.dueDate, { style: 'short', era })}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </div>
    </SurfaceCard>
  );
}
