import { AlertCircle, CalendarX2, Clock4, Flame, Sparkles } from 'lucide-react';
import type { Task } from '@/types';
import { cn, type SmartPlanningInsight } from '@/utils';
import { SurfaceCard } from '@/components/ui';

export interface SmartPlanningCardProps {
  insights: SmartPlanningInsight[];
  onOpenTaskDetail: (task: Task) => void;
}

export function SmartPlanningCard({
  insights,
  onOpenTaskDetail,
}: SmartPlanningCardProps) {
  if (insights.length === 0) {
    return null;
  }

  return (
    <SurfaceCard padding="md" aria-labelledby="smart-planning-heading">
      <div className="flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
          <Sparkles className="h-4 w-4" aria-hidden="true" />
        </div>
        <h2
          id="smart-planning-heading"
          className="text-base font-semibold text-ink-primary"
        >
          ต้องให้ความสนใจ
        </h2>
      </div>

      <div className="mt-3.5 grid grid-cols-1 gap-3 md:grid-cols-2">
        {insights.map((insight) => {
          const Icon =
            insight.kind === 'overdue'
              ? AlertCircle
              : insight.kind === 'approaching_deadline'
                ? Clock4
                : insight.kind === 'high_priority'
                  ? Flame
                  : CalendarX2;

          return (
            <div
              key={insight.id}
              className={cn(
                'rounded-xl border p-3.5',
                insight.severity === 'urgent'
                  ? 'border-rose-200 bg-rose-50/40'
                  : insight.severity === 'warning'
                    ? 'border-amber-200/80 bg-amber-50/35'
                    : 'border-border-subtle bg-surface-subtle/50',
              )}
            >
              <div className="flex items-start gap-2.5">
                <Icon
                  className={cn(
                    'mt-0.5 h-4 w-4 shrink-0',
                    insight.severity === 'urgent'
                      ? 'text-rose-700'
                      : insight.severity === 'warning'
                        ? 'text-amber-700'
                        : 'text-accent',
                  )}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink-primary">
                    {insight.title}
                  </p>

                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {insight.tasks.slice(0, 3).map((task) => (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => onOpenTaskDetail(task)}
                        className="inline-flex max-w-[180px] items-center rounded-lg border border-border-subtle bg-surface px-2.5 py-1 text-xs font-medium text-ink-primary transition-colors hover:border-accent hover:text-accent"
                      >
                        <span className="truncate">{task.title}</span>
                      </button>
                    ))}
                    {insight.tasks.length > 3 ? (
                      <span className="inline-flex items-center px-1.5 text-xs text-ink-muted">
                        +{insight.tasks.length - 3} งาน
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </SurfaceCard>
  );
}
