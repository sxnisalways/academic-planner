import { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Plus } from 'lucide-react';
import type {
  CalendarEra,
  ISODateString,
  Project,
  Subject,
  Subtask,
  Task,
} from '@/types';
import { formatThaiDate } from '@/utils';
import { Badge, EmptyState, SurfaceCard } from '@/components/ui';
import { TaskRowItem } from '@/components/tasks';

export interface TodayTasksCardProps {
  selectedDateIso: ISODateString;
  todayIso: ISODateString;
  activeTasks: Task[];
  completedTasks: Task[];
  subjectById: Map<string, Subject>;
  projectById: Map<string, Project>;
  subtasksByTaskId: Map<string, Subtask[]>;
  era: CalendarEra;
  onToggleComplete: (task: Task) => void;
  onOpenDetail: (task: Task) => void;
  onEditTask: (task: Task) => void;
  onDeleteTask: (task: Task) => void;
  onAddTaskForDate: (dateIso: ISODateString) => void;
}

export function TodayTasksCard({
  selectedDateIso,
  todayIso,
  activeTasks,
  completedTasks,
  subjectById,
  projectById,
  subtasksByTaskId,
  era,
  onToggleComplete,
  onOpenDetail,
  onEditTask,
  onDeleteTask,
  onAddTaskForDate,
}: TodayTasksCardProps) {
  const [showCompleted, setShowCompleted] = useState(false);
  const isToday = selectedDateIso === todayIso;
  const shortDate = formatThaiDate(selectedDateIso, { style: 'short', era });

  return (
    <SurfaceCard
      padding="md"
      aria-labelledby="today-tasks-heading"
      className="flex h-full flex-col"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="today-tasks-heading"
              className="text-base font-semibold text-ink-primary"
            >
              {isToday ? 'งานวันนี้' : `งานวันที่ ${shortDate}`}
            </h2>
            <p className="text-xs text-ink-muted">
              {shortDate} · กิจกรรม / งานที่วางแผนทำหรือครบกำหนดส่งวันนี้
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Badge tone={activeTasks.length > 0 ? 'accent' : 'neutral'}>
            {activeTasks.length} งาน
          </Badge>
          <button
            type="button"
            onClick={() => onAddTaskForDate(selectedDateIso)}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-border-subtle bg-surface-subtle px-2.5 text-xs font-medium text-ink-primary transition-colors hover:bg-surface-muted"
          >
            <Plus className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            <span>เพิ่ม</span>
          </button>
        </div>
      </div>

      <div className="mt-5 flex-1">
        {activeTasks.length === 0 && completedTasks.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 className="h-5 w-5" aria-hidden="true" />}
            title={
              isToday
                ? 'ยังไม่มีงานที่กำหนดสำหรับวันนี้'
                : `ยังไม่มีงานในวันที่ ${shortDate}`
            }
            description="คุณสามารถเพิ่มงานผ่าน Quick Add ด้านบน หรือระบุวันที่จะทำ (Scheduled Date) เพื่อวางแผนงานสำหรับวันนี้"
            footer={
              <button
                type="button"
                onClick={() => onAddTaskForDate(selectedDateIso)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-accent-soft px-4 text-xs font-medium text-accent transition-colors hover:bg-accent/15"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>เพิ่มงานในวันนี้</span>
              </button>
            }
          />
        ) : (
          <div className="space-y-3">
            {activeTasks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-surface-subtle/40 px-4 py-5 text-center text-xs text-ink-secondary">
                งานทั้งหมดในวันนี้เสร็จสมบูรณ์แล้ว
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeTasks.map((task) => (
                  <TaskRowItem
                    key={task.id}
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
                    onOpenDetail={onOpenDetail}
                    onEdit={onEditTask}
                    onDelete={onDeleteTask}
                    compact
                  />
                ))}
              </div>
            )}

            {completedTasks.length > 0 ? (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowCompleted((prev) => !prev)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink-primary"
                >
                  {showCompleted ? (
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>ทำเสร็จแล้ว ({completedTasks.length})</span>
                </button>

                {showCompleted ? (
                  <div className="mt-2 space-y-2">
                    {completedTasks.map((task) => (
                      <TaskRowItem
                        key={task.id}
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
                        onOpenDetail={onOpenDetail}
                        onEdit={onEditTask}
                        onDelete={onDeleteTask}
                        compact
                      />
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </SurfaceCard>
  );
}
