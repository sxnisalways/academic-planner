import {
  Archive,
  ArchiveRestore,
  CalendarRange,
  Pencil,
  Trash2,
} from 'lucide-react';
import type {
  CalendarEra,
  Milestone,
  Project,
  Semester,
  Subject,
  Task,
} from '@/types';
import {
  calculateProjectProgress,
  cn,
  formatSemesterDateRange,
  getProjectStatusLabel,
  getTaskPriorityLabel,
  PASTEL_PALETTE,
} from '@/utils';
import { Badge, SurfaceCard } from '@/components/ui';

export interface ProjectCardProps {
  project: Project;
  subject?: Subject;
  semester?: Semester;
  tasks: Task[];
  milestones: Milestone[];
  era: CalendarEra;
  isSelected: boolean;
  onSelect: (project: Project) => void;
  onEdit: (project: Project) => void;
  onArchiveToggle: (project: Project) => void;
  onDelete: (project: Project) => void;
}

export function ProjectCard({
  project,
  subject,
  semester,
  tasks,
  milestones,
  era,
  isSelected,
  onSelect,
  onEdit,
  onArchiveToggle,
  onDelete,
}: ProjectCardProps) {
  const colorKey = project.color ?? subject?.color ?? 'sage';
  const palette = PASTEL_PALETTE[colorKey] ?? PASTEL_PALETTE.sage;
  const progress = calculateProjectProgress(tasks, milestones);
  const dateRange = formatSemesterDateRange(
    project.startDate,
    project.dueDate,
    era,
  );

  const statusTone =
    project.status === 'completed'
      ? 'accent'
      : project.status === 'active'
        ? 'sky'
        : project.status === 'on_hold'
          ? 'butter'
          : 'stone';

  return (
    <SurfaceCard
      padding="none"
      className={cn(
        'flex h-full flex-col overflow-hidden transition-all',
        isSelected
          ? 'border-accent ring-2 ring-accent/20'
          : 'hover:border-border',
      )}
    >
      <div
        className="h-1.5 w-full shrink-0"
        style={{ backgroundColor: palette.dot }}
        aria-hidden="true"
      />

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={statusTone} className="px-2.5 py-0.5 text-[11px]">
              {getProjectStatusLabel(project.status)}
            </Badge>
            <Badge
              tone={
                project.priority === 'high'
                  ? 'rose'
                  : project.priority === 'medium'
                    ? 'butter'
                    : 'stone'
              }
              className="px-2.5 py-0.5 text-[11px]"
            >
              สำคัญ{getTaskPriorityLabel(project.priority)}
            </Badge>
          </div>

          <div className="-mt-1.5 -mr-1.5 flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => onEdit(project)}
              aria-label={`แก้ไขโปรเจกต์ ${project.title}`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-subtle hover:text-ink-primary"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onArchiveToggle(project)}
              aria-label={
                project.isArchived
                  ? `กู้คืนโปรเจกต์ ${project.title}`
                  : `เก็บโปรเจกต์เข้าคลัง ${project.title}`
              }
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-subtle hover:text-ink-primary"
            >
              {project.isArchived ? (
                <ArchiveRestore className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Archive className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onDelete(project)}
              aria-label={`ลบโปรเจกต์ ${project.title}`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-rose-50 hover:text-rose-700"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onSelect(project)}
          className="mt-2.5 text-left"
        >
          <h3 className="text-base font-semibold leading-snug text-ink-primary hover:text-accent">
            {project.title}
          </h3>
        </button>

        {project.description ? (
          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-ink-secondary">
            {project.description}
          </p>
        ) : null}

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {subject ? (
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium"
              style={{
                backgroundColor: PASTEL_PALETTE[subject.color].bg,
                color: PASTEL_PALETTE[subject.color].text,
              }}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: PASTEL_PALETTE[subject.color].dot }}
                aria-hidden="true"
              />
              {subject.code ? `${subject.code} · ` : ''}
              {subject.name}
            </span>
          ) : null}

          {semester ? (
            <Badge tone="neutral" className="px-2 py-0.5 text-[11px]">
              {semester.name}
            </Badge>
          ) : null}
        </div>

        {dateRange ? (
          <p className="mt-2.5 flex items-center gap-1.5 text-xs text-ink-muted">
            <CalendarRange className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{dateRange}</span>
          </p>
        ) : null}

        <div className="mt-auto pt-4">
          <div className="flex items-center justify-between text-xs">
            <span className="text-ink-muted">
              งาน {progress.completedTasks}/{progress.totalTasks} · ไมล์สโตน{' '}
              {progress.completedMilestones}/{progress.totalMilestones}
            </span>
            <span className="font-semibold tabular-nums text-accent">
              {progress.percentage}%
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${progress.percentage}%`,
                backgroundColor: palette.dot,
              }}
            />
          </div>

          <button
            type="button"
            onClick={() => onSelect(project)}
            className={cn(
              'mt-3 inline-flex min-h-[38px] w-full items-center justify-center rounded-xl border text-xs font-medium transition-colors',
              isSelected
                ? 'border-accent/30 bg-accent-soft text-accent'
                : 'border-border-subtle bg-surface-subtle/60 text-ink-secondary hover:bg-surface-muted hover:text-ink-primary',
            )}
          >
            {isSelected ? 'กำลังดูรายละเอียด' : 'ดูรายละเอียด & ไทม์ไลน์'}
          </button>
        </div>
      </div>
    </SurfaceCard>
  );
}
