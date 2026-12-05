import { useState } from 'react';
import {
  CalendarClock,
  Check,
  CheckSquare,
  Flag,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  deleteMilestone,
  toggleMilestoneCompleted,
  toggleSubtaskCompleted,
  toggleTaskCompleted,
} from '@/database';
import type {
  CalendarEra,
  ISODateString,
  Milestone,
  Project,
  Semester,
  Subject,
  Subtask,
  Task,
} from '@/types';
import {
  calculateProjectProgress,
  cn,
  formatSemesterDateRange,
  formatThaiDate,
  getMilestoneStatusLabel,
  getProjectStatusLabel,
  PASTEL_PALETTE,
} from '@/utils';
import { Badge, ConfirmDialog, EmptyState, SurfaceCard } from '@/components/ui';
import { TaskRowItem } from '@/components/tasks';
import { ProjectTimeline } from './ProjectTimeline';

export interface ProjectDetailPanelProps {
  project: Project;
  allProjects: Project[];
  subject?: Subject;
  semester?: Semester;
  milestones: Milestone[];
  tasks: Task[];
  subtasksByTaskId: Map<string, Subtask[]>;
  subjectById: Map<string, Subject>;
  projectById: Map<string, Project>;
  todayIso: ISODateString;
  era: CalendarEra;
  onSelectProject: (projectId: string) => void;
  onEditProject: (project: Project) => void;
  onDeleteProject: (project: Project) => void;
  onAddMilestone: () => void;
  onEditMilestone: (milestone: Milestone) => void;
  onAddTask: () => void;
  onOpenTaskDetail: (task: Task) => void;
  onEditTask: (task: Task) => void;
  onDeleteTask: (task: Task) => void;
}

export function ProjectDetailPanel({
  project,
  allProjects,
  subject,
  semester,
  milestones,
  tasks,
  subtasksByTaskId,
  subjectById,
  projectById,
  todayIso,
  era,
  onSelectProject,
  onEditProject,
  onDeleteProject,
  onAddMilestone,
  onEditMilestone,
  onAddTask,
  onOpenTaskDetail,
  onEditTask,
  onDeleteTask,
}: ProjectDetailPanelProps) {
  const [milestoneToDelete, setMilestoneToDelete] = useState<Milestone | null>(
    null,
  );

  const progress = calculateProjectProgress(tasks, milestones);
  const colorKey = project.color ?? subject?.color ?? 'sage';
  const palette = PASTEL_PALETTE[colorKey] ?? PASTEL_PALETTE.sage;
  const dateRange = formatSemesterDateRange(
    project.startDate,
    project.dueDate,
    era,
  );

  const upcomingDeadlines: Array<{
    id: string;
    kind: 'ไมล์สโตน' | 'งาน';
    title: string;
    dueDate: string;
    task?: Task;
  }> = [
    ...milestones
      .filter((m) => m.status !== 'completed' && Boolean(m.dueDate))
      .map((m) => ({
        id: `ms-${m.id}`,
        kind: 'ไมล์สโตน' as const,
        title: m.title,
        dueDate: m.dueDate!,
      })),
    ...tasks
      .filter((t) => t.status !== 'done' && Boolean(t.dueDate))
      .map((t) => ({
        id: `task-${t.id}`,
        kind: 'งาน' as const,
        title: t.title,
        dueDate: t.dueDate!,
        task: t,
      })),
  ].sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  return (
    <SurfaceCard padding="lg" className="space-y-6">
      {/* Header & Real Calculated Progress */}
      <div className="flex flex-col gap-4 border-b border-border-subtle pb-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="accent">{getProjectStatusLabel(project.status)}</Badge>
            {subject ? (
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium"
                style={{
                  backgroundColor: PASTEL_PALETTE[subject.color].bg,
                  color: PASTEL_PALETTE[subject.color].text,
                }}
              >
                {subject.code ? `${subject.code} · ` : ''}
                {subject.name}
              </span>
            ) : null}
            {semester ? <Badge tone="neutral">{semester.name}</Badge> : null}
          </div>

          <h3 className="mt-2.5 text-xl font-semibold text-ink-primary">
            {project.title}
          </h3>

          {project.description ? (
            <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
              {project.description}
            </p>
          ) : null}

          {dateRange ? (
            <p className="mt-2 text-xs text-ink-muted">ระยะเวลา: {dateRange}</p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onEditProject(project)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 text-xs font-medium text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            <span>แก้ไขโปรเจกต์</span>
          </button>
          <button
            type="button"
            onClick={() => onDeleteProject(project)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>ลบโปรเจกต์</span>
          </button>
        </div>
      </div>

      {/* Progress Summary Bar */}
      <div className="rounded-xl border border-border-subtle bg-surface-subtle/45 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-ink-primary">
            ความคืบหน้าโดยรวม ({progress.completedItems}/{progress.totalItems}{' '}
            รายการ)
          </span>
          <span className="text-sm font-semibold tabular-nums text-accent">
            {progress.percentage}%
          </span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-surface-muted">
          <div
            className="h-full rounded-full transition-all"
            style={{
              width: `${progress.percentage}%`,
              backgroundColor: palette.dot,
            }}
          />
        </div>
        <p className="mt-2 text-xs text-ink-muted">
          คำนวณจากงานที่เสร็จแล้ว ({progress.completedTasks}/
          {progress.totalTasks}) และไมล์สโตนที่เสร็จสิ้น (
          {progress.completedMilestones}/{progress.totalMilestones})
        </p>
      </div>

      {/* Project Visual Timeline */}
      <ProjectTimeline
        project={project}
        allProjects={allProjects}
        milestones={milestones}
        tasks={tasks}
        todayIso={todayIso}
        era={era}
        onSelectProject={onSelectProject}
        onOpenTaskDetail={onOpenTaskDetail}
      />

      {/* Upcoming Deadlines + Milestones Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Milestones */}
        <div className="lg:col-span-7">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h4 className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
              <Flag className="h-4 w-4 text-accent" aria-hidden="true" />
              <span>ไมล์สโตน ({milestones.length})</span>
            </h4>
            <button
              type="button"
              onClick={onAddMilestone}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-accent-soft px-3 text-xs font-medium text-accent hover:bg-accent/15"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>เพิ่มไมล์สโตน</span>
            </button>
          </div>

          {milestones.length === 0 ? (
            <EmptyState
              icon={<Flag className="h-5 w-5" aria-hidden="true" />}
              title="ยังไม่มีไมล์สโตนในโปรเจกต์นี้"
              description="แบ่งโปรเจกต์เป็นระยะย่อยเพื่อติดตามความคืบหน้าได้ชัดเจนขึ้น"
            />
          ) : (
            <ul className="space-y-2">
              {milestones.map((ms) => {
                const isCompleted = ms.status === 'completed';
                return (
                  <li
                    key={ms.id}
                    className="flex items-start justify-between gap-2.5 rounded-xl border border-border-subtle bg-surface px-3.5 py-3"
                  >
                    <button
                      type="button"
                      onClick={() => void toggleMilestoneCompleted(ms.id)}
                      aria-label={
                        isCompleted
                          ? `ยกเลิกไมล์สโตนเสร็จสิ้น: ${ms.title}`
                          : `ทำไมล์สโตนเสร็จสิ้น: ${ms.title}`
                      }
                      className={cn(
                        'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors',
                        isCompleted
                          ? 'border-accent bg-accent text-white'
                          : 'border-border bg-surface text-transparent hover:border-accent',
                      )}
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                    </button>

                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          'text-sm font-medium text-ink-primary',
                          isCompleted && 'line-through text-ink-muted',
                        )}
                      >
                        {ms.title}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                        <Badge
                          tone={isCompleted ? 'accent' : 'neutral'}
                          className="px-2 py-0 text-[10px]"
                        >
                          {getMilestoneStatusLabel(ms.status)}
                        </Badge>
                        {ms.dueDate ? (
                          <span>
                            กำหนด{' '}
                            {formatThaiDate(ms.dueDate, { style: 'short', era })}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => onEditMilestone(ms)}
                        aria-label={`แก้ไขไมล์สโตน ${ms.title}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-subtle hover:text-ink-primary"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setMilestoneToDelete(ms)}
                        aria-label={`ลบไมล์สโตน ${ms.title}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-rose-50 hover:text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Upcoming Deadlines in Project */}
        <div className="lg:col-span-5">
          <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink-primary">
            <CalendarClock
              className="h-4 w-4 text-[#85513d]"
              aria-hidden="true"
            />
            <span>กำหนดส่งในโปรเจกต์</span>
          </h4>

          {upcomingDeadlines.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-surface-subtle/40 px-4 py-6 text-center text-xs text-ink-muted">
              ไม่มีกำหนดส่งที่ค้างอยู่ในโปรเจกต์นี้
            </div>
          ) : (
            <ul className="space-y-2">
              {upcomingDeadlines.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2.5 rounded-xl border border-border-subtle bg-surface-subtle/45 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <span className="text-[10px] font-medium text-ink-muted">
                      {item.kind}
                    </span>
                    {item.task ? (
                      <button
                        type="button"
                        onClick={() => onOpenTaskDetail(item.task!)}
                        className="block truncate text-left text-xs font-medium text-ink-primary hover:text-accent"
                      >
                        {item.title}
                      </button>
                    ) : (
                      <p className="truncate text-xs font-medium text-ink-primary">
                        {item.title}
                      </p>
                    )}
                  </div>
                  <Badge tone="neutral" className="shrink-0 px-2 py-0.5 text-[11px]">
                    {formatThaiDate(item.dueDate, { style: 'short', era })}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Associated Tasks & Subtasks */}
      <div>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
            <CheckSquare className="h-4 w-4 text-accent" aria-hidden="true" />
            <span>งานและงานย่อยในโปรเจกต์ ({tasks.length})</span>
          </h4>
          <button
            type="button"
            onClick={onAddTask}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-accent px-3.5 text-xs font-medium text-white hover:bg-accent-hover"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>เพิ่มงานในโปรเจกต์นี้</span>
          </button>
        </div>

        {tasks.length === 0 ? (
          <EmptyState
            icon={<CheckSquare className="h-5 w-5" aria-hidden="true" />}
            title="ยังไม่มีงานในโปรเจกต์นี้"
            description="เพิ่มงานที่เกี่ยวข้องและแตกเป็นงานย่อย (Subtasks) เพื่อคำนวณความคืบหน้าอัตโนมัติ"
          />
        ) : (
          <div className="space-y-3">
            {tasks.map((task) => {
              const subtasks = subtasksByTaskId.get(task.id) ?? [];
              return (
                <div key={task.id} className="space-y-1.5">
                  <TaskRowItem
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
                    subtasks={subtasks}
                    todayIso={todayIso}
                    era={era}
                    onToggleComplete={(t) => void toggleTaskCompleted(t.id)}
                    onOpenDetail={onOpenTaskDetail}
                    onEdit={onEditTask}
                    onDelete={onDeleteTask}
                  />

                  {subtasks.length > 0 ? (
                    <div className="ml-6 rounded-xl border border-border-subtle bg-surface-subtle/40 px-3 py-2 sm:ml-10">
                      <ul className="space-y-1">
                        {subtasks.map((sub) => (
                          <li key={sub.id}>
                            <button
                              type="button"
                              onClick={() => void toggleSubtaskCompleted(sub.id)}
                              className="flex w-full items-center gap-2 py-1 text-left text-xs"
                            >
                              <span
                                className={cn(
                                  'flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                                  sub.isCompleted
                                    ? 'border-accent bg-accent text-white'
                                    : 'border-border bg-surface text-transparent',
                                )}
                              >
                                <Check className="h-3 w-3" aria-hidden="true" />
                              </span>
                              <span
                                className={cn(
                                  sub.isCompleted
                                    ? 'line-through text-ink-muted'
                                    : 'text-ink-secondary',
                                )}
                              >
                                {sub.title}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={milestoneToDelete !== null}
        onClose={() => setMilestoneToDelete(null)}
        title="ยืนยันการลบไมล์สโตน"
        description={
          milestoneToDelete
            ? `ต้องการลบไมล์สโตน "${milestoneToDelete.title}" ใช่หรือไม่? งานที่เคยเชื่อมโยงกับไมล์สโตนนี้จะยังคงอยู่ในโปรเจกต์`
            : ''
        }
        confirmLabel="ลบไมล์สโตน"
        tone="danger"
        onConfirm={async () => {
          if (milestoneToDelete) {
            await deleteMilestone(milestoneToDelete.id);
          }
        }}
      />
    </SurfaceCard>
  );
}
