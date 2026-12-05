import { useState, type FormEvent } from 'react';
import {
  CalendarClock,
  CalendarDays,
  Check,
  Clock,
  ExternalLink,
  FolderKanban,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  createSubtask,
  deleteSubtask,
  deleteTask,
  toggleSubtaskCompleted,
  toggleTaskCompleted,
  updateSubtask,
  updateTask,
} from '@/database';
import type {
  CalendarEra,
  ISODateString,
  Milestone,
  Project,
  Subject,
  Subtask,
  Task,
  TaskPriority,
  TaskStatus,
} from '@/types';
import {
  calculateSubtaskProgress,
  cn,
  formatThaiDate,
  getTaskCategoryLabel,
  isTaskOverdue,
  PASTEL_PALETTE,
  TASK_PRIORITY_OPTIONS,
  TASK_STATUS_OPTIONS,
} from '@/utils';
import { Badge, ConfirmDialog, Modal } from '@/components/ui';

export interface TaskDetailModalProps {
  task: Task | null;
  onClose: () => void;
  onEdit: (task: Task) => void;
  subject?: Subject;
  project?: Project;
  milestone?: Milestone;
  subtasks: Subtask[];
  todayIso: ISODateString;
  era: CalendarEra;
}

export function TaskDetailModal({
  task,
  onClose,
  onEdit,
  subject,
  project,
  milestone,
  subtasks,
  todayIso,
  era,
}: TaskDetailModalProps) {
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [editingSubtaskId, setEditingSubtaskId] = useState<string | null>(null);
  const [editingSubtaskTitle, setEditingSubtaskTitle] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!task) {
    return null;
  }

  const isDone = task.status === 'done';
  const overdue = isTaskOverdue(task, todayIso);
  const subtaskProgress = calculateSubtaskProgress(subtasks);
  const subjectPalette = subject
    ? PASTEL_PALETTE[subject.color] ?? PASTEL_PALETTE.sage
    : undefined;

  const handleAddSubtask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const trimmed = newSubtaskTitle.trim();
    if (!trimmed) {
      return;
    }
    try {
      await createSubtask({ taskId: task.id, title: trimmed });
      setNewSubtaskTitle('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถเพิ่มงานย่อยได้');
    }
  };

  const handleSaveSubtaskEdit = async (subtaskId: string) => {
    setError(null);
    const trimmed = editingSubtaskTitle.trim();
    if (!trimmed) {
      setEditingSubtaskId(null);
      return;
    }
    try {
      await updateSubtask(subtaskId, { title: trimmed });
      setEditingSubtaskId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถแก้ไขงานย่อยได้');
    }
  };

  return (
    <>
      <Modal
        isOpen={Boolean(task)}
        onClose={onClose}
        title="รายละเอียดงาน"
        maxWidthClass="sm:max-w-xl"
      >
        <div className="space-y-5">
          {/* Title & Completion Toggle */}
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => void toggleTaskCompleted(task.id)}
              aria-label={isDone ? 'ยกเลิกสถานะเสร็จแล้ว' : 'ทำเสร็จแล้ว'}
              className={cn(
                'mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors',
                isDone
                  ? 'border-accent bg-accent text-white'
                  : 'border-border bg-surface text-ink-muted hover:border-accent',
              )}
            >
              <Check className="h-5 w-5" aria-hidden="true" />
            </button>

            <div className="min-w-0 flex-1">
              <h3
                className={cn(
                  'text-base font-semibold leading-snug text-ink-primary sm:text-lg',
                  isDone && 'line-through text-ink-muted',
                )}
              >
                {task.title}
              </h3>

              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {subject && subjectPalette ? (
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium"
                    style={{
                      backgroundColor: subjectPalette.bg,
                      color: subjectPalette.text,
                    }}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: subjectPalette.dot }}
                      aria-hidden="true"
                    />
                    {subject.code ? `${subject.code} · ` : ''}
                    {subject.name}
                  </span>
                ) : null}

                {project ? (
                  <Badge tone="neutral">
                    <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
                    {project.title}
                  </Badge>
                ) : null}

                {milestone ? (
                  <Badge tone="lavender">ไมล์สโตน: {milestone.title}</Badge>
                ) : null}

                <Badge tone="neutral">{getTaskCategoryLabel(task.category)}</Badge>
                {overdue ? <Badge tone="rose">เลยกำหนด</Badge> : null}
              </div>
            </div>
          </div>

          {/* Inline Status & Priority */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-border-subtle bg-surface-subtle/50 p-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="detail-task-status"
                className="block text-xs font-medium text-ink-muted"
              >
                สถานะงาน
              </label>
              <select
                id="detail-task-status"
                value={task.status}
                onChange={(e) =>
                  void updateTask(task.id, {
                    status: e.target.value as TaskStatus,
                  })
                }
                className="mt-1 min-h-[40px] w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink-primary"
              >
                {TASK_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="detail-task-priority"
                className="block text-xs font-medium text-ink-muted"
              >
                ความสำคัญ
              </label>
              <select
                id="detail-task-priority"
                value={task.priority}
                onChange={(e) =>
                  void updateTask(task.id, {
                    priority: e.target.value as TaskPriority,
                  })
                }
                className="mt-1 min-h-[40px] w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink-primary"
              >
                {TASK_PRIORITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Dates & Estimates */}
          <div className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-3">
            <div className="rounded-xl border border-border-subtle bg-surface px-3 py-2.5">
              <span className="flex items-center gap-1 text-ink-muted">
                <CalendarDays className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                วันที่วางแผนทำ
              </span>
              <p className="mt-1 font-medium text-ink-primary">
                {task.scheduledDate
                  ? formatThaiDate(task.scheduledDate, { style: 'medium', era })
                  : 'ยังไม่ได้กำหนด'}
              </p>
            </div>

            <div className="rounded-xl border border-border-subtle bg-surface px-3 py-2.5">
              <span className="flex items-center gap-1 text-ink-muted">
                <CalendarClock
                  className="h-3.5 w-3.5 text-accent"
                  aria-hidden="true"
                />
                วันครบกำหนดส่ง
              </span>
              <p
                className={cn(
                  'mt-1 font-medium',
                  overdue ? 'text-rose-700' : 'text-ink-primary',
                )}
              >
                {task.dueDate
                  ? `${formatThaiDate(task.dueDate, { style: 'medium', era })}${
                      task.dueTime ? ` (${task.dueTime})` : ''
                    }`
                  : 'ไม่มีวันกำหนดส่ง'}
              </p>
            </div>

            <div className="rounded-xl border border-border-subtle bg-surface px-3 py-2.5">
              <span className="flex items-center gap-1 text-ink-muted">
                <Clock className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                เวลาโดยประมาณ
              </span>
              <p className="mt-1 font-medium text-ink-primary">
                {task.estimatedMinutes !== undefined
                  ? `${task.estimatedMinutes} นาที`
                  : 'ไม่ระบุ'}
              </p>
            </div>
          </div>

          {/* Description / Notes */}
          {task.description ? (
            <div className="rounded-xl border border-border-subtle bg-surface-subtle/40 p-3.5">
              <p className="text-xs font-medium text-ink-muted">บันทึกเพิ่มเติม</p>
              <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-ink-primary">
                {task.description}
              </p>
            </div>
          ) : null}

          {/* Links */}
          {task.links && task.links.length > 0 ? (
            <div>
              <p className="text-xs font-medium text-ink-muted">ลิงก์ที่แนบไว้</p>
              <ul className="mt-2 space-y-1.5">
                {task.links.map((link, idx) => (
                  <li key={idx}>
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[36px] max-w-full items-center gap-1.5 rounded-lg border border-border-subtle bg-surface-subtle/60 px-3 py-1.5 text-xs font-medium text-accent hover:bg-accent-soft"
                    >
                      <ExternalLink
                        className="h-3.5 w-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="truncate">{link.label || link.url}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {/* Subtasks Checklist */}
          <div className="rounded-xl border border-border-subtle bg-surface p-3.5 sm:p-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-semibold text-ink-primary">
                งานย่อย (Subtasks)
              </h4>
              <Badge tone={subtaskProgress.total > 0 ? 'accent' : 'neutral'}>
                {subtaskProgress.completed}/{subtaskProgress.total} เสร็จแล้ว
              </Badge>
            </div>

            {subtaskProgress.total > 0 ? (
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                <div
                  className="h-full rounded-full bg-accent transition-all"
                  style={{ width: `${subtaskProgress.percentage}%` }}
                />
              </div>
            ) : null}

            <ul className="mt-3 space-y-2">
              {subtasks.map((sub) => (
                <li
                  key={sub.id}
                  className="flex items-center gap-2 rounded-lg border border-border-subtle bg-surface-subtle/40 px-2.5 py-2"
                >
                  <button
                    type="button"
                    onClick={() => void toggleSubtaskCompleted(sub.id)}
                    aria-label={
                      sub.isCompleted
                        ? `ยกเลิกงานย่อย ${sub.title}`
                        : `ทำเสร็จแล้ว ${sub.title}`
                    }
                    className={cn(
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors',
                      sub.isCompleted
                        ? 'border-accent bg-accent text-white'
                        : 'border-border bg-surface text-transparent',
                    )}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>

                  {editingSubtaskId === sub.id ? (
                    <input
                      type="text"
                      value={editingSubtaskTitle}
                      onChange={(e) => setEditingSubtaskTitle(e.target.value)}
                      onBlur={() => void handleSaveSubtaskEdit(sub.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleSaveSubtaskEdit(sub.id);
                        } else if (e.key === 'Escape') {
                          setEditingSubtaskId(null);
                        }
                      }}
                      autoFocus
                      className="min-h-[34px] flex-1 rounded-lg border border-accent bg-surface px-2.5 text-sm text-ink-primary"
                    />
                  ) : (
                    <span
                      className={cn(
                        'min-w-0 flex-1 text-sm',
                        sub.isCompleted
                          ? 'line-through text-ink-muted'
                          : 'text-ink-primary',
                      )}
                    >
                      {sub.title}
                    </span>
                  )}

                  <button
                    type="button"
                    aria-label={`แก้ไขงานย่อย ${sub.title}`}
                    onClick={() => {
                      setEditingSubtaskId(sub.id);
                      setEditingSubtaskTitle(sub.title);
                    }}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-surface hover:text-ink-primary"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    aria-label={`ลบงานย่อย ${sub.title}`}
                    onClick={() => void deleteSubtask(sub.id)}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-rose-50 hover:text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>

            <form
              onSubmit={(e) => void handleAddSubtask(e)}
              className="mt-3 flex gap-2"
            >
              <input
                type="text"
                value={newSubtaskTitle}
                onChange={(e) => setNewSubtaskTitle(e.target.value)}
                placeholder="เพิ่มงานย่อย..."
                aria-label="เพิ่มงานย่อย"
                className="min-h-[42px] flex-1 rounded-xl border border-border bg-surface px-3 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent"
              />
              <button
                type="submit"
                className="inline-flex min-h-[42px] items-center gap-1 rounded-xl bg-accent-soft px-3.5 text-xs font-medium text-accent transition-colors hover:bg-accent/15 sm:text-sm"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>เพิ่ม</span>
              </button>
            </form>
          </div>

          {error ? (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
            >
              {error}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-border-subtle pt-3">
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 text-sm font-medium text-rose-700 transition-colors hover:bg-rose-100"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>ลบงาน</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(task);
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-accent px-5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
              <span>แก้ไขรายละเอียด</span>
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        title="ยืนยันการลบงาน"
        description={`ต้องการลบงาน "${task.title}" รวมถึงงานย่อยทั้งหมดในงานนี้ใช่หรือไม่?`}
        confirmLabel="ลบงาน"
        tone="danger"
        onConfirm={async () => {
          await deleteTask(task.id);
          onClose();
        }}
      />
    </>
  );
}
