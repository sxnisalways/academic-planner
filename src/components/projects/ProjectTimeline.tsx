import {
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Flag,
} from 'lucide-react';
import type {
  CalendarEra,
  ISODateString,
  Milestone,
  Project,
  Task,
} from '@/types';
import { cn, formatThaiDate } from '@/utils';
import { Badge } from '@/components/ui';

export interface ProjectTimelineProps {
  project: Project;
  allProjects: Project[];
  milestones: Milestone[];
  tasks: Task[];
  todayIso: ISODateString;
  era: CalendarEra;
  onSelectProject: (projectId: string) => void;
  onOpenTaskDetail: (task: Task) => void;
}

interface TimelineNode {
  id: string;
  kind: 'start' | 'milestone' | 'task' | 'due';
  date?: ISODateString;
  title: string;
  completed?: boolean;
  task?: Task;
}

export function ProjectTimeline({
  project,
  allProjects,
  milestones,
  tasks,
  todayIso,
  era,
  onSelectProject,
  onOpenTaskDetail,
}: ProjectTimelineProps) {
  const currentIndex = allProjects.findIndex((p) => p.id === project.id);
  const prevProject = currentIndex > 0 ? allProjects[currentIndex - 1] : null;
  const nextProject =
    currentIndex >= 0 && currentIndex < allProjects.length - 1
      ? allProjects[currentIndex + 1]
      : null;

  const nodes: TimelineNode[] = [];

  if (project.startDate) {
    nodes.push({
      id: `start-${project.id}`,
      kind: 'start',
      date: project.startDate,
      title: 'เริ่มต้นโปรเจกต์',
      completed: project.startDate <= todayIso,
    });
  }

  for (const ms of milestones) {
    nodes.push({
      id: `ms-${ms.id}`,
      kind: 'milestone',
      date: ms.dueDate,
      title: ms.title,
      completed: ms.status === 'completed',
    });
  }

  for (const task of tasks) {
    if (task.dueDate) {
      nodes.push({
        id: `task-${task.id}`,
        kind: 'task',
        date: task.dueDate,
        title: task.title,
        completed: task.status === 'done',
        task,
      });
    }
  }

  if (project.dueDate) {
    nodes.push({
      id: `due-${project.id}`,
      kind: 'due',
      date: project.dueDate,
      title: 'กำหนดส่งโปรเจกต์',
      completed: project.status === 'completed',
    });
  }

  nodes.sort((a, b) => {
    const dateA = a.date ?? '9999-12-31';
    const dateB = b.date ?? '9999-12-31';
    if (dateA !== dateB) {
      return dateA.localeCompare(dateB);
    }
    const order = { start: 0, milestone: 1, task: 2, due: 3 };
    return order[a.kind] - order[b.kind];
  });

  // Compute today progress position on span bar if both startDate and dueDate exist
  let spanProgressPct: number | null = null;
  if (project.startDate && project.dueDate) {
    const startMs = Date.parse(`${project.startDate}T00:00:00Z`);
    const endMs = Date.parse(`${project.dueDate}T00:00:00Z`);
    const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
    if (endMs > startMs) {
      const ratio = Math.max(
        0,
        Math.min(1, (todayMs - startMs) / (endMs - startMs)),
      );
      spanProgressPct = Math.round(ratio * 100);
    }
  }

  return (
    <div className="rounded-2xl border border-border-subtle bg-surface-subtle/40 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-ink-primary">
            ไทม์ไลน์โปรเจกต์ (Timeline)
          </h4>
          <p className="text-xs text-ink-muted">
            {project.startDate
              ? `เริ่ม ${formatThaiDate(project.startDate, { style: 'short', era })}`
              : 'ยังไม่ระบุวันเริ่ม'}{' '}
            →{' '}
            {project.dueDate
              ? `ส่ง ${formatThaiDate(project.dueDate, { style: 'short', era })}`
              : 'ยังไม่ระบุวันส่ง'}
          </p>
        </div>

        {allProjects.length > 1 ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!prevProject}
              onClick={() => prevProject && onSelectProject(prevProject.id)}
              aria-label="โปรเจกต์ก่อนหน้า"
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-border-subtle bg-surface px-2.5 text-xs font-medium text-ink-secondary hover:bg-surface-subtle disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">ก่อนหน้า</span>
            </button>
            <button
              type="button"
              disabled={!nextProject}
              onClick={() => nextProject && onSelectProject(nextProject.id)}
              aria-label="โปรเจกต์ถัดไป"
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-border-subtle bg-surface px-2.5 text-xs font-medium text-ink-secondary hover:bg-surface-subtle disabled:opacity-40"
            >
              <span className="hidden sm:inline">ถัดไป</span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>

      {/* Date span bar */}
      {spanProgressPct !== null ? (
        <div className="mt-4 rounded-xl border border-border-subtle bg-surface px-3.5 py-3">
          <div className="flex items-center justify-between text-[11px] text-ink-muted">
            <span>
              {formatThaiDate(project.startDate!, { style: 'short', era })}
            </span>
            <span className="font-medium text-accent">
              วันนี้ ({formatThaiDate(todayIso, { style: 'short', era })})
            </span>
            <span>
              {formatThaiDate(project.dueDate!, { style: 'short', era })}
            </span>
          </div>
          <div className="relative mt-2 h-2 w-full rounded-full bg-surface-muted">
            <div
              className="h-full rounded-full bg-accent-soft"
              style={{ width: `${spanProgressPct}%` }}
            />
            <span
              className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-accent shadow-xs"
              style={{ left: `${spanProgressPct}%` }}
              title="วันนี้"
            />
          </div>
        </div>
      ) : null}

      {/* Scrollable Horizontal Timeline Nodes */}
      {nodes.length === 0 ? (
        <p className="mt-4 py-4 text-center text-xs text-ink-muted">
          ยังไม่มีจุดกำหนดเวลา — เพิ่มวันเริ่ม/วันส่ง หรือเพิ่มไมล์สโตนเพื่อแสดงไทม์ไลน์
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto pb-2">
          <div className="relative flex min-w-max items-stretch gap-3">
            {nodes.map((node, idx) => {
              const isMilestone = node.kind === 'milestone';
              const isTask = node.kind === 'task';
              const isStartOrDue = node.kind === 'start' || node.kind === 'due';

              return (
                <div
                  key={node.id}
                  className="relative flex w-48 shrink-0 flex-col rounded-xl border border-border-subtle bg-surface p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        'flex h-6 w-6 items-center justify-center rounded-full text-xs',
                        node.completed
                          ? 'bg-accent text-white'
                          : isMilestone
                            ? 'bg-[#efebf7] text-[#5a4b78]'
                            : isTask
                              ? 'bg-[#f9ece6] text-[#85513d]'
                              : 'bg-surface-muted text-ink-secondary',
                      )}
                    >
                      {node.completed ? (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : isMilestone ? (
                        <Flag className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <CalendarClock className="h-3 w-3" aria-hidden="true" />
                      )}
                    </span>

                    <Badge
                      tone={
                        node.completed
                          ? 'accent'
                          : isMilestone
                            ? 'lavender'
                            : isTask
                              ? 'peach'
                              : isStartOrDue
                                ? 'neutral'
                                : 'neutral'
                      }
                      className="px-2 py-0.5 text-[10px]"
                    >
                      {node.kind === 'start'
                        ? 'เริ่ม'
                        : node.kind === 'due'
                          ? 'วันส่ง'
                          : isMilestone
                            ? 'ไมล์สโตน'
                            : 'กำหนดส่งงาน'}
                    </Badge>
                  </div>

                  {isTask && node.task ? (
                    <button
                      type="button"
                      onClick={() => onOpenTaskDetail(node.task!)}
                      className="mt-2 text-left text-xs font-semibold text-ink-primary hover:text-accent"
                    >
                      <span className="line-clamp-2">{node.title}</span>
                    </button>
                  ) : (
                    <p
                      className={cn(
                        'mt-2 line-clamp-2 text-xs font-semibold',
                        node.completed
                          ? 'text-ink-muted line-through'
                          : 'text-ink-primary',
                      )}
                    >
                      {node.title}
                    </p>
                  )}

                  <p className="mt-auto pt-2 text-[11px] text-ink-muted">
                    {node.date
                      ? formatThaiDate(node.date, { style: 'short', era })
                      : 'ไม่ระบุวันที่'}
                  </p>

                  {idx < nodes.length - 1 ? (
                    <span
                      className="pointer-events-none absolute top-6 -right-3 h-0.5 w-3 bg-border"
                      aria-hidden="true"
                    />
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
