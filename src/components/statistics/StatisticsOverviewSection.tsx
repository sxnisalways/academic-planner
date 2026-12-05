import { useState } from 'react';
import { BarChart3, ChevronDown, ChevronUp } from 'lucide-react';
import {
  PASTEL_PALETTE,
  type AcademicStatistics,
} from '@/utils';
import { Badge, SurfaceCard } from '@/components/ui';

export interface StatisticsOverviewSectionProps {
  stats: AcademicStatistics;
}

export function StatisticsOverviewSection({
  stats,
}: StatisticsOverviewSectionProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <SurfaceCard padding="md" aria-labelledby="academic-stats-heading">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
          </div>
          <h2
            id="academic-stats-heading"
            className="text-base font-semibold text-ink-primary"
          >
            ภาพรวม
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <Badge tone="accent">{stats.completionRate}%</Badge>
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-border-subtle bg-surface-subtle px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink-primary"
          >
            <span>{expanded ? 'ซ่อนรายละเอียด' : 'ดูรายละเอียด'}</span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-border-subtle bg-surface-subtle/50 px-3.5 py-2.5">
          <p className="text-xs text-ink-muted">ทั้งหมด</p>
          <p className="mt-0.5 text-xl font-semibold tabular-nums text-ink-primary">
            {stats.totalTasks}
          </p>
        </div>
        <div className="rounded-xl border border-border-subtle bg-surface-subtle/50 px-3.5 py-2.5">
          <p className="text-xs text-ink-muted">เสร็จแล้ว</p>
          <p className="mt-0.5 text-xl font-semibold tabular-nums text-accent">
            {stats.completedTasks}
          </p>
        </div>
        <div className="rounded-xl border border-border-subtle bg-surface-subtle/50 px-3.5 py-2.5">
          <p className="text-xs text-ink-muted">คงค้าง</p>
          <p className="mt-0.5 text-xl font-semibold tabular-nums text-ink-primary">
            {stats.incompleteTasks}
          </p>
        </div>
        <div className="rounded-xl border border-border-subtle bg-surface-subtle/50 px-3.5 py-2.5">
          <p className="text-xs text-ink-muted">เลยกำหนด</p>
          <p
            className={
              stats.overdueTasks > 0
                ? 'mt-0.5 text-xl font-semibold tabular-nums text-rose-700'
                : 'mt-0.5 text-xl font-semibold tabular-nums text-ink-primary'
            }
          >
            {stats.overdueTasks}
          </p>
        </div>
      </div>

      {/* Sleek Progress Bar */}
      {stats.totalTasks > 0 ? (
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
          <div
            className="h-full rounded-full bg-accent transition-all"
            style={{ width: `${stats.completionRate}%` }}
          />
        </div>
      ) : null}

      {/* Expandable Breakdowns */}
      {expanded ? (
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* Tasks by Subject */}
          <div className="rounded-xl border border-border-subtle bg-surface p-3.5">
            <h3 className="text-xs font-semibold text-ink-secondary">
              งานแยกตามรายวิชา
            </h3>
            {stats.bySubject.length === 0 ? (
              <p className="mt-3 text-xs text-ink-muted">ยังไม่มีข้อมูลงาน</p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {stats.bySubject.slice(0, 5).map((row) => {
                  const palette = PASTEL_PALETTE[row.color] ?? PASTEL_PALETTE.sage;
                  const pct =
                    row.total === 0
                      ? 0
                      : Math.round((row.completed / row.total) * 100);
                  return (
                    <li key={row.subjectId ?? 'unassigned'}>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="flex min-w-0 items-center gap-1.5 text-ink-primary">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: palette.dot }}
                            aria-hidden="true"
                          />
                          <span className="truncate">
                            {row.code ? `${row.code} · ` : ''}
                            {row.label}
                          </span>
                        </span>
                        <span className="shrink-0 tabular-nums text-ink-muted">
                          {row.completed}/{row.total}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: palette.dot,
                          }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Tasks by Priority */}
          <div className="rounded-xl border border-border-subtle bg-surface p-3.5">
            <h3 className="text-xs font-semibold text-ink-secondary">
              งานแยกตามความสำคัญ
            </h3>
            <ul className="mt-3 space-y-2.5">
              {stats.byPriority.map((row) => {
                const pct =
                  stats.totalTasks === 0
                    ? 0
                    : Math.round((row.total / stats.totalTasks) * 100);
                const barColor =
                  row.priority === 'high'
                    ? 'var(--pastel-rose-dot)'
                    : row.priority === 'medium'
                      ? 'var(--pastel-butter-dot)'
                      : 'var(--pastel-stone-dot)';
                return (
                  <li key={row.priority}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-ink-primary">{row.label}</span>
                      <span className="tabular-nums text-ink-muted">
                        {row.total} งาน (ค้าง {row.incomplete})
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, backgroundColor: barColor }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Project Progress */}
          <div className="rounded-xl border border-border-subtle bg-surface p-3.5">
            <h3 className="text-xs font-semibold text-ink-secondary">
              ความคืบหน้าโปรเจกต์
            </h3>
            {stats.projectProgress.length === 0 ? (
              <p className="mt-3 text-xs text-ink-muted">
                ยังไม่มีโปรเจกต์ที่กำลังดำเนินการ
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {stats.projectProgress.slice(0, 5).map((row) => {
                  const palette = PASTEL_PALETTE[row.color] ?? PASTEL_PALETTE.sage;
                  return (
                    <li key={row.projectId}>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate text-ink-primary">
                          {row.title}
                        </span>
                        <span className="shrink-0 tabular-nums font-medium text-accent">
                          {row.percentage}%
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${row.percentage}%`,
                            backgroundColor: palette.dot,
                          }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </SurfaceCard>
  );
}
