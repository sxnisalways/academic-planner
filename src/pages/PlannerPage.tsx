import { useMemo, useState } from 'react';
import { deleteTask, toggleTaskCompleted } from '@/database';
import type { AcademicDataState } from '@/hooks';
import type { CalendarEra, ISODateString, Task } from '@/types';
import {
  addDays,
  computeAcademicStatistics,
  formatThaiDate,
  generateSmartPlanningInsights,
  getPlannerUpcomingItems,
  getTasksForPlannerDay,
  getThaiGreeting,
  getWeekRangeMondayFirst,
  type BangkokNowParts,
} from '@/utils';
import { PageHeader } from '@/components/layout';
import {
  SmartPlanningCard,
  TodayTasksCard,
  UpcomingDeadlinesCard,
  WeeklyOverviewCard,
} from '@/components/planner';
import { StatisticsOverviewSection } from '@/components/statistics';
import {
  QuickAddTaskCard,
  TaskDetailModal,
  TaskFormModal,
  type TaskFormPreset,
} from '@/components/tasks';
import { Badge, ConfirmDialog } from '@/components/ui';

export interface PlannerPageProps {
  now: BangkokNowParts;
  era: CalendarEra;
  data: AcademicDataState;
}

type TaskModalState =
  | { open: false }
  | { open: true; mode: 'create'; preset?: TaskFormPreset }
  | { open: true; mode: 'edit'; task: Task };

export function PlannerPage({ now, era, data }: PlannerPageProps) {
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDateIso, setSelectedDateIso] = useState<ISODateString>(
    now.isoDate,
  );
  const [taskModal, setTaskModal] = useState<TaskModalState>({ open: false });
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null);
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);

  const referenceDateIso = useMemo(
    () => addDays(now.isoDate, weekOffset * 7),
    [now.isoDate, weekOffset],
  );

  const week = useMemo(
    () => getWeekRangeMondayFirst(referenceDateIso, now.isoDate),
    [referenceDateIso, now.isoDate],
  );

  const dayTasks = useMemo(
    () => getTasksForPlannerDay(data.tasks, selectedDateIso),
    [data.tasks, selectedDateIso],
  );

  const excludeTaskIds = useMemo(() => {
    if (selectedDateIso !== now.isoDate) {
      return new Set<string>();
    }
    return new Set(dayTasks.active.map((t) => t.id));
  }, [selectedDateIso, now.isoDate, dayTasks.active]);

  const upcomingItems = useMemo(
    () =>
      getPlannerUpcomingItems(
        data.tasks,
        data.milestones,
        now.isoDate,
        excludeTaskIds,
      ),
    [data.tasks, data.milestones, now.isoDate, excludeTaskIds],
  );

  const smartInsights = useMemo(
    () =>
      generateSmartPlanningInsights({
        tasks: data.tasks,
        todayIso: now.isoDate,
      }),
    [data.tasks, now.isoDate],
  );

  const statistics = useMemo(
    () =>
      computeAcademicStatistics({
        tasks: data.tasks,
        subjects: data.subjects,
        projects: data.projects,
        milestones: data.milestones,
        todayIso: now.isoDate,
      }),
    [data.tasks, data.subjects, data.projects, data.milestones, now.isoDate],
  );

  const detailTask = detailTaskId
    ? data.tasks.find((t) => t.id === detailTaskId) ?? null
    : null;

  const greeting = getThaiGreeting(now.hour);
  const fullThaiDate = formatThaiDate(now.isoDate, { style: 'full', era });

  const handleShiftWeek = (delta: number) => {
    const nextOffset = weekOffset + delta;
    setWeekOffset(nextOffset);
    setSelectedDateIso(addDays(now.isoDate, nextOffset * 7));
  };

  const handleResetCurrentWeek = () => {
    setWeekOffset(0);
    setSelectedDateIso(now.isoDate);
  };

  return (
    <div>
      <PageHeader
        title={greeting}
        subtitle={`${fullThaiDate} · เขตเวลา Asia/Bangkok`}
        trailing={<Badge tone="accent">สัปดาห์เริ่มต้นวันจันทร์</Badge>}
      />

      <div className="space-y-6">
        <QuickAddTaskCard
          subjects={data.subjects}
          defaultDueDate={selectedDateIso}
          era={era}
          onExpandFullForm={(preset) =>
            setTaskModal({ open: true, mode: 'create', preset })
          }
        />

        <WeeklyOverviewCard
          week={week}
          tasks={data.tasks}
          selectedDateIso={selectedDateIso}
          onSelectDate={setSelectedDateIso}
          onPrevWeek={() => handleShiftWeek(-1)}
          onNextWeek={() => handleShiftWeek(1)}
          onResetCurrentWeek={handleResetCurrentWeek}
          isCurrentWeek={weekOffset === 0}
          era={era}
        />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <TodayTasksCard
              selectedDateIso={selectedDateIso}
              todayIso={now.isoDate}
              activeTasks={dayTasks.active}
              completedTasks={dayTasks.completed}
              subjectById={data.subjectById}
              projectById={data.projectById}
              subtasksByTaskId={data.subtasksByTaskId}
              era={era}
              onToggleComplete={(task) => void toggleTaskCompleted(task.id)}
              onOpenDetail={(task) => setDetailTaskId(task.id)}
              onEditTask={(task) =>
                setTaskModal({ open: true, mode: 'edit', task })
              }
              onDeleteTask={(task) => setTaskToDelete(task)}
              onAddTaskForDate={(dateIso) =>
                setTaskModal({
                  open: true,
                  mode: 'create',
                  preset: { scheduledDate: dateIso },
                })
              }
            />
          </div>
          <div className="lg:col-span-5">
            <UpcomingDeadlinesCard
              items={upcomingItems}
              subjectById={data.subjectById}
              era={era}
              onOpenTaskDetail={(task) => setDetailTaskId(task.id)}
            />
          </div>
        </div>

        <SmartPlanningCard
          insights={smartInsights}
          onOpenTaskDetail={(task) => setDetailTaskId(task.id)}
        />

        <StatisticsOverviewSection stats={statistics} />
      </div>

      <TaskFormModal
        isOpen={taskModal.open}
        onClose={() => setTaskModal({ open: false })}
        mode={taskModal.open ? taskModal.mode : 'create'}
        initialTask={
          taskModal.open && taskModal.mode === 'edit'
            ? taskModal.task
            : undefined
        }
        preset={
          taskModal.open && taskModal.mode === 'create'
            ? taskModal.preset
            : undefined
        }
        subjects={data.subjects}
        projects={data.projects}
        milestones={data.milestones}
        era={era}
      />

      <TaskDetailModal
        task={detailTask}
        onClose={() => setDetailTaskId(null)}
        onEdit={(task) => setTaskModal({ open: true, mode: 'edit', task })}
        subject={
          detailTask?.subjectId
            ? data.subjectById.get(detailTask.subjectId)
            : undefined
        }
        project={
          detailTask?.projectId
            ? data.projectById.get(detailTask.projectId)
            : undefined
        }
        milestone={
          detailTask?.milestoneId
            ? data.milestoneById.get(detailTask.milestoneId)
            : undefined
        }
        subtasks={
          detailTask ? data.subtasksByTaskId.get(detailTask.id) ?? [] : []
        }
        todayIso={now.isoDate}
        era={era}
      />

      <ConfirmDialog
        isOpen={taskToDelete !== null}
        onClose={() => setTaskToDelete(null)}
        title="ยืนยันการลบงาน"
        description={
          taskToDelete
            ? `ต้องการลบงาน "${taskToDelete.title}" รวมถึงงานย่อยทั้งหมดในงานนี้ใช่หรือไม่? การลบนี้จะไม่กระทบรายวิชา โปรเจกต์ หรือไมล์สโตน`
            : ''
        }
        confirmLabel="ลบงาน"
        tone="danger"
        onConfirm={async () => {
          if (taskToDelete) {
            await deleteTask(taskToDelete.id);
            if (detailTaskId === taskToDelete.id) {
              setDetailTaskId(null);
            }
          }
        }}
      />
    </div>
  );
}
