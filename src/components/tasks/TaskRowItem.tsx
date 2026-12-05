import {
  CalendarClock,
  CalendarDays,
  Check,
  CheckSquare,
  FolderKanban,
  Link2,
  Pencil,
  Trash2,
} from 'lucide-react';
import type {
  CalendarEra,
  ISODateString,
  Project,
  Subject,
  Subtask,
  Task,
} from '@/types';
import {
  calculateSubtaskProgress,
  cn,
  formatThaiDate,
  getTaskCategoryLabel,
  getTaskPriorityLabel,
  getTaskStatusLabel,
  isTaskOverdue,
  PASTEL_PALETTE,
} from '@/utils';
import { Badge } from '@/components/ui';

export interface TaskRowItemProps {
  task: Task;
  subject?: Subject;
  project?: Project;
  subtasks?: Subtask[];
  todayIso: ISODateString;
  era: CalendarEra;
  onToggleComplete: (task: Task) => void;
  onOpenDetail: (task: Task) => void;
  onEdit?: (task: Task) => void;
  onDelete?: (task: Task) => void;
  compact?: boolean;
}

export function TaskRowItem({
  task,
  subject,
  project,
  subtasks = [],
  todayIso,
  era,
  onToggleComplete,
  onOpenDetail,
  onEdit,
  onDelete,
  compact = false,
}: TaskRowItemProps) {
  const isDone = task.status === 'done';
  const overdue = isTaskOverdue(task, todayIso);
  const dueToday = !isDone && task.dueDate === todayIso;
  const subtaskProgress = calculateSubtaskProgress(subtasks);
  const subjectPalette = subject
    ? PASTEL_PALETTE[subject.color] ?? PASTEL_PALETTE.sage
    : undefined;
  const isActivityCategory =
    task.category === 'exam' ||
    task.category === 'lab' ||
    task.category === 'class_activity';

  const priorityTone =
    task.priority === 'high'
      ? 'rose'
      : task.priority === 'medium'
        ? 'butter'
        : 'stone';

  return (
    <div
      className={cn(
        'group flex items-start gap-2.5 rounded-xl border bg-surface px-3 py-3 transition-colors sm:gap-3 sm:px-4',
        overdue
          ? 'border-rose-200 bg-rose-50/35'
          : 'border-border-subtle hover:border-border',
        isDone && 'bg-surface-subtle/45 opacity-75',
      )}
    >
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onToggleComplete(task);
        }}
        aria-label={
          isDone ? `ยกเลิกการทำเสร็จ: ${task.title}` : `ทำเสร็จแล้ว: ${task.title}`
        }
        className={cn(
          'mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors',
          isDone
            ? 'bg-accent-soft text-accent'
            : 'text-ink-muted hover:bg-surface-subtle hover:text-accent',
        )}
      >
        <span
          className={cn(
            'flex h-5 w-5 items-center justify-center rounded-full border transition-colors',
            isDone
              ? 'border-accent bg-accent text-white'
              : 'border-border bg-surface',
          )}
        >
          {isDone ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
        </span>
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => onOpenDetail(task)}
            className="min-w-0 flex-1 text-left"
          >
            <p
              className={cn(
                'text-sm font-medium leading-snug text-ink-primary break-words',
                isDone && 'line-through text-ink-muted',
              )}
            >
              {task.title}
            </p>
          </button>

          {onEdit || onDelete ? (
            <div className="-mt-1 -mr-1 flex shrink-0 items-center gap-0.5">
              {onEdit ? (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onEdit(task);
                  }}
                  aria-label={`แก้ไขงาน ${task.title}`}
                  title="แก้ไข"
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink-primary"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}

              {onDelete ? (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onDelete(task);
                  }}
                  aria-label={`ลบงาน ${task.title}`}
                  title="ลบงาน"
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-rose-50 hover:text-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {subject && subjectPalette ? (
            <span
              className="inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium"
              style={{
                backgroundColor: subjectPalette.bg,
                color: subjectPalette.text,
              }}
            >
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: subjectPalette.dot }}
                aria-hidden="true"
              />
              <span className="truncate">
                {subject.code ? `${subject.code} · ` : ''}
                {subject.name}
              </span>
            </span>
          ) : null}

          {!compact && project ? (
            <Badge tone="neutral" className="px-2 py-0.5 text-[11px]">
              <FolderKanban className="h-3 w-3" aria-hidden="true" />
              <span className="max-w-[140px] truncate">{project.title}</span>
            </Badge>
          ) : null}

          <Badge tone={priorityTone} className="px-2 py-0.5 text-[11px]">
            สำคัญ{getTaskPriorityLabel(task.priority)}
          </Badge>

          {!compact || isActivityCategory ? (
            <Badge
              tone={isActivityCategory ? 'sky' : 'neutral'}
              className="px-2 py-0.5 text-[11px]"
            >
              {getTaskCategoryLabel(task.category)}
            </Badge>
          ) : null}

          {task.status === 'waiting' || task.status === 'in_progress' ? (
            <Badge
              tone={task.status === 'waiting' ? 'lavender' : 'sky'}
              className="px-2 py-0.5 text-[11px]"
            >
              {getTaskStatusLabel(task.status)}
            </Badge>
          ) : null}

          {overdue ? (
            <Badge tone="rose" className="px-2 py-0.5 text-[11px]">
              เลยกำหนด
            </Badge>
          ) : dueToday ? (
            <Badge tone="peach" className="px-2 py-0.5 text-[11px]">
              ส่งวันนี้
            </Badge>
          ) : null}
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
          {task.scheduledDate ? (
            <span className="inline-flex items-center gap-1 text-accent">
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                แผนทำ {formatThaiDate(task.scheduledDate, { style: 'short', era })}
              </span>
            </span>
          ) : null}

          {task.dueDate ? (
            <span
              className={cn(
                'inline-flex items-center gap-1',
                overdue ? 'font-medium text-rose-700' : 'text-ink-secondary',
              )}
            >
              <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                ส่ง {formatThaiDate(task.dueDate, { style: 'short', era })}
                {task.dueTime ? ` · ${task.dueTime}` : ''}
              </span>
            </span>
          ) : null}

          {subtaskProgress.total > 0 ? (
            <span className="inline-flex items-center gap-1">
              <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                ย่อย {subtaskProgress.completed}/{subtaskProgress.total}
              </span>
            </span>
          ) : null}

          {task.links && task.links.length > 0 ? (
            <span className="inline-flex items-center gap-1">
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{task.links.length} ลิงก์</span>
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
