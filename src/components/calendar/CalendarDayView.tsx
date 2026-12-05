import { CalendarClock, CalendarDays, FolderKanban, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import type {
  CalendarEra,
  ISODateString,
  Milestone,
  Project,
  Subject,
  Subtask,
  Task,
} from '@/types';
import { formatThaiDate, getCalendarDayEntries } from '@/utils';
import { Badge, EmptyState } from '@/components/ui';
import { TaskRowItem } from '@/components/tasks';

export interface CalendarDayViewProps {
  selectedDateIso: ISODateString;
  todayIso: ISODateString;
  tasks: Task[];
  milestones: Milestone[];
  subjectById: Map<string, Subject>;
  projectById: Map<string, Project>;
  subtasksByTaskId: Map<string, Subtask[]>;
  era: CalendarEra;
  onToggleComplete: (task: Task) => void;
  onOpenTaskDetail: (task: Task) => void;
  onEditTask: (task: Task) => void;
  onDeleteTask: (task: Task) => void;
  onAddTaskForDate: (dateIso: ISODateString, target: 'scheduled' | 'due') => void;
}

export function CalendarDayView({
  selectedDateIso,
  todayIso,
  tasks,
  milestones,
  subjectById,
  projectById,
  subtasksByTaskId,
  era,
  onToggleComplete,
  onOpenTaskDetail,
  onEditTask,
  onDeleteTask,
  onAddTaskForDate,
}: CalendarDayViewProps) {
  const entries = getCalendarDayEntries(selectedDateIso, tasks, milestones);
  const fullDateLabel = formatThaiDate(selectedDateIso, {
    style: 'full',
    era,
  });

  const hasAny =
    entries.uniqueTasks.length > 0 || entries.milestones.length > 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h3 className="text-base font-semibold text-ink-primary">
            {fullDateLabel}
          </h3>
          <p className="text-xs text-ink-muted">
            แยกแสดงกิจกรรม/แผนทำงาน และวันครบกำหนดส่งในวันที่เลือก
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onAddTaskForDate(selectedDateIso, 'scheduled')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-accent px-3.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>เพิ่มกิจกรรม / งานวันนี้</span>
          </button>
          <button
            type="button"
            onClick={() => onAddTaskForDate(selectedDateIso, 'due')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#ba7a61]/35 bg-[#f9ece6] px-3.5 text-xs font-medium text-[#85513d] transition-colors hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>เพิ่มกำหนดส่งวันนี้</span>
          </button>
        </div>
      </div>

      {!hasAny ? (
        <EmptyState
          icon={<CalendarDays className="h-5 w-5" aria-hidden="true" />}
          title="ไม่มีกิจกรรมหรืองานในวันที่เลือก"
          description="คุณสามารถเพิ่มกิจกรรม (เช่น สอบ แล็บ อ่านหนังสือ) หรือเพิ่มงานที่มีกำหนดส่งลงในวันนี้ได้โดยตรง"
        />
      ) : (
        <div className="space-y-4">
          {/* Same-day both scheduled & due band (zero duplication) */}
          {entries.bothDateTasks.length > 0 ? (
            <div className="rounded-2xl border border-accent/25 bg-accent-soft/25 p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-primary">
                  <CalendarClock
                    className="h-4 w-4 text-accent"
                    aria-hidden="true"
                  />
                  <span>วางแผนทำและครบกำหนดส่งวันนี้</span>
                </span>
                <Badge tone="accent">{entries.bothDateTasks.length} งาน</Badge>
              </div>
              <div className="space-y-2.5">
                {entries.bothDateTasks.map((task) => (
                  <TaskRowItem
                    key={`day-both-${task.id}`}
                    task={task}
                    subject={
                      task.subjectId
                        ? subjectById.get(task.subjectId)
                        : undefined
                    }
                    project={
                      task.projectId
                        ? projectById.get(task.projectId)
                        : undefined
                    }
                    subtasks={subtasksByTaskId.get(task.id)}
                    todayIso={todayIso}
                    era={era}
                    onToggleComplete={onToggleComplete}
                    onOpenDetail={onOpenTaskDetail}
                    onEdit={onEditTask}
                    onDelete={onDeleteTask}
                  />
                ))}
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Scheduled Activities / Planned Work */}
            <div className="rounded-2xl border border-border-subtle bg-surface-subtle/40 p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-primary">
                  <CalendarDays
                    className="h-4 w-4 text-accent"
                    aria-hidden="true"
                  />
                  <span>กิจกรรม / แผนทำงาน (Scheduled)</span>
                </span>
                <Badge tone="accent">{entries.scheduledTasks.length} รายการ</Badge>
              </div>

              {entries.scheduledTasks.length === 0 ? (
                <p className="py-4 text-center text-xs text-ink-muted">
                  ไม่มีกิจกรรมหรือแผนทำงานอื่นในวันนี้
                </p>
              ) : (
                <div className="space-y-2.5">
                  {entries.scheduledTasks.map((task) => (
                    <TaskRowItem
                      key={`day-sched-${task.id}`}
                      task={task}
                      subject={
                        task.subjectId
                          ? subjectById.get(task.subjectId)
                          : undefined
                      }
                      project={
                        task.projectId
                          ? projectById.get(task.projectId)
                          : undefined
                      }
                      subtasks={subtasksByTaskId.get(task.id)}
                      todayIso={todayIso}
                      era={era}
                      onToggleComplete={onToggleComplete}
                      onOpenDetail={onOpenTaskDetail}
                      onEdit={onEditTask}
                      onDelete={onDeleteTask}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Deadlines & Milestones */}
            <div className="rounded-2xl border border-border-subtle bg-surface-subtle/40 p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-primary">
                  <CalendarClock
                    className="h-4 w-4 text-[#85513d]"
                    aria-hidden="true"
                  />
                  <span>กำหนดส่ง & ไมล์สโตน (Deadlines)</span>
                </span>
                <Badge tone="peach">
                  {entries.deadlineTasks.length + entries.milestones.length}{' '}
                  รายการ
                </Badge>
              </div>

              {entries.deadlineTasks.length === 0 &&
              entries.milestones.length === 0 ? (
                <p className="py-4 text-center text-xs text-ink-muted">
                  ไม่มีกำหนดส่งหรือไมล์สโตนในวันนี้
                </p>
              ) : (
                <div className="space-y-2.5">
                  {entries.deadlineTasks.map((task) => (
                    <TaskRowItem
                      key={`day-due-${task.id}`}
                      task={task}
                      subject={
                        task.subjectId
                          ? subjectById.get(task.subjectId)
                          : undefined
                      }
                      project={
                        task.projectId
                          ? projectById.get(task.projectId)
                          : undefined
                      }
                      subtasks={subtasksByTaskId.get(task.id)}
                      todayIso={todayIso}
                      era={era}
                      onToggleComplete={onToggleComplete}
                      onOpenDetail={onOpenTaskDetail}
                      onEdit={onEditTask}
                      onDelete={onDeleteTask}
                    />
                  ))}

                  {entries.milestones.map((ms) => (
                    <Link
                      key={`day-ms-${ms.id}`}
                      to={`/projects?project=${ms.projectId}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#7c6ca1]/25 bg-[#efebf7]/60 px-3.5 py-3 transition-colors hover:bg-[#efebf7]"
                    >
                      <div className="min-w-0">
                        <Badge tone="lavender" className="px-2 py-0.5 text-[11px]">
                          <FolderKanban className="h-3 w-3" aria-hidden="true" />
                          ไมล์สโตนโปรเจกต์
                        </Badge>
                        <p className="mt-1 truncate text-sm font-medium text-ink-primary">
                          {ms.title}
                        </p>
                      </div>
                      <Badge tone="neutral">ดูโปรเจกต์</Badge>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
