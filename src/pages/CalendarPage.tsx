import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { deleteTask, toggleTaskCompleted } from '@/database';
import type { AcademicDataState } from '@/hooks';
import type { CalendarEra, ISODateString, Task } from '@/types';
import {
  addDays,
  cn,
  createCalendarTaskPreset,
  formatThaiDate,
  formatThaiMonthYear,
  formatWeekRangeThai,
  getMonthCalendarGrid,
  getWeekRangeMondayFirst,
  parseISODate,
  shiftMonth,
  type BangkokNowParts,
} from '@/utils';
import {
  CalendarDayView,
  CalendarMonthView,
  CalendarWeekView,
} from '@/components/calendar';
import { PageHeader } from '@/components/layout';
import {
  TaskDetailModal,
  TaskFormModal,
  type TaskFormPreset,
} from '@/components/tasks';
import { ConfirmDialog, SurfaceCard } from '@/components/ui';

export interface CalendarPageProps {
  now: BangkokNowParts;
  era: CalendarEra;
  data: AcademicDataState;
}

type CalendarViewMode = 'month' | 'week' | 'day';

type TaskModalState =
  | { open: false }
  | { open: true; mode: 'create'; preset?: TaskFormPreset }
  | { open: true; mode: 'edit'; task: Task };

export function CalendarPage({ now, era, data }: CalendarPageProps) {
  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [selectedDateIso, setSelectedDateIso] = useState<ISODateString>(
    now.isoDate,
  );
  const [displayYear, setDisplayYear] = useState(now.year);
  const [displayMonth, setDisplayMonth] = useState(now.month);
  const [taskModal, setTaskModal] = useState<TaskModalState>({ open: false });
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null);
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);

  const monthCells = useMemo(
    () => getMonthCalendarGrid(displayYear, displayMonth, now.isoDate),
    [displayYear, displayMonth, now.isoDate],
  );

  const week = useMemo(
    () => getWeekRangeMondayFirst(selectedDateIso, now.isoDate),
    [selectedDateIso, now.isoDate],
  );

  const detailTask = detailTaskId
    ? data.tasks.find((t) => t.id === detailTaskId) ?? null
    : null;

  const handleSelectDate = (isoDate: ISODateString) => {
    setSelectedDateIso(isoDate);
    const parsed = parseISODate(isoDate);
    setDisplayYear(parsed.year);
    setDisplayMonth(parsed.month);
  };

  const handlePrev = () => {
    if (viewMode === 'month') {
      const next = shiftMonth(displayYear, displayMonth, -1);
      setDisplayYear(next.year);
      setDisplayMonth(next.month);
      setSelectedDateIso(
        `${String(next.year).padStart(4, '0')}-${String(next.month).padStart(2, '0')}-01`,
      );
    } else if (viewMode === 'week') {
      handleSelectDate(addDays(selectedDateIso, -7));
    } else {
      handleSelectDate(addDays(selectedDateIso, -1));
    }
  };

  const handleNext = () => {
    if (viewMode === 'month') {
      const next = shiftMonth(displayYear, displayMonth, 1);
      setDisplayYear(next.year);
      setDisplayMonth(next.month);
      setSelectedDateIso(
        `${String(next.year).padStart(4, '0')}-${String(next.month).padStart(2, '0')}-01`,
      );
    } else if (viewMode === 'week') {
      handleSelectDate(addDays(selectedDateIso, 7));
    } else {
      handleSelectDate(addDays(selectedDateIso, 1));
    }
  };

  const handleToday = () => {
    handleSelectDate(now.isoDate);
  };

  const handleAddTaskForDate = (
    dateIso: ISODateString,
    target: 'scheduled' | 'due' = 'scheduled',
  ) => {
    setTaskModal({
      open: true,
      mode: 'create',
      preset: createCalendarTaskPreset(dateIso, target),
    });
  };

  const periodTitle =
    viewMode === 'month'
      ? formatThaiMonthYear(displayYear, displayMonth, era)
      : viewMode === 'week'
        ? formatWeekRangeThai(week.start, week.end, era)
        : formatThaiDate(selectedDateIso, { style: 'full', era });

  return (
    <div>
      <PageHeader
        title="ปฏิทิน"
        trailing={
          <button
            type="button"
            onClick={() => handleAddTaskForDate(selectedDateIso, 'scheduled')}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-accent-hover"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>เพิ่มงานวันที่เลือก</span>
          </button>
        }
      />

      <div className="space-y-6">
        <SurfaceCard padding="md">
          {/* Controls bar */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrev}
                aria-label="ช่วงก่อนหน้า"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border-subtle bg-surface-subtle text-ink-secondary hover:bg-surface-muted hover:text-ink-primary"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleToday}
                className="inline-flex min-h-[40px] items-center rounded-xl border border-border-subtle bg-surface-subtle px-3 text-xs font-medium text-accent hover:bg-accent-soft"
              >
                วันนี้
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label="ช่วงถัดไป"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border-subtle bg-surface-subtle text-ink-secondary hover:bg-surface-muted hover:text-ink-primary"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <h2 className="ml-1 text-sm font-semibold text-ink-primary sm:text-base">
                {periodTitle}
              </h2>
            </div>

            <div
              role="tablist"
              aria-label="มุมมองปฏิทิน"
              className="inline-flex rounded-xl border border-border-subtle bg-surface-subtle p-1"
            >
              {(
                [
                  { id: 'month', label: 'รายเดือน' },
                  { id: 'week', label: 'รายสัปดาห์' },
                  { id: 'day', label: 'รายวัน' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={viewMode === tab.id}
                  onClick={() => setViewMode(tab.id)}
                  className={cn(
                    'min-h-[36px] rounded-lg px-3.5 text-xs font-medium transition-colors',
                    viewMode === tab.id
                      ? 'bg-surface text-accent shadow-xs'
                      : 'text-ink-secondary hover:text-ink-primary',
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Minimal Legend */}
          <div className="mt-4 flex flex-wrap items-center gap-4 border-b border-border-subtle pb-3.5 text-xs text-ink-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
              แผนงาน / กิจกรรม
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#ba7a61]" aria-hidden="true" />
              กำหนดส่ง
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#7c6ca1]" aria-hidden="true" />
              ไมล์สโตน
            </span>
          </div>

          {/* Calendar Body */}
          <div className="mt-4">
            {viewMode === 'month' ? (
              <CalendarMonthView
                cells={monthCells}
                selectedDateIso={selectedDateIso}
                onSelectDate={handleSelectDate}
                tasks={data.tasks}
                milestones={data.milestones}
              />
            ) : viewMode === 'week' ? (
              <CalendarWeekView
                week={week}
                selectedDateIso={selectedDateIso}
                onSelectDate={handleSelectDate}
                tasks={data.tasks}
                milestones={data.milestones}
                era={era}
                onOpenTaskDetail={(task) => setDetailTaskId(task.id)}
                onAddTaskForDate={(iso) =>
                  handleAddTaskForDate(iso, 'scheduled')
                }
              />
            ) : (
              <CalendarDayView
                selectedDateIso={selectedDateIso}
                todayIso={now.isoDate}
                tasks={data.tasks}
                milestones={data.milestones}
                subjectById={data.subjectById}
                projectById={data.projectById}
                subtasksByTaskId={data.subtasksByTaskId}
                era={era}
                onToggleComplete={(task) => void toggleTaskCompleted(task.id)}
                onOpenTaskDetail={(task) => setDetailTaskId(task.id)}
                onEditTask={(task) =>
                  setTaskModal({ open: true, mode: 'edit', task })
                }
                onDeleteTask={(task) => setTaskToDelete(task)}
                onAddTaskForDate={handleAddTaskForDate}
              />
            )}
          </div>
        </SurfaceCard>

        {/* Selected Date Drill-down under Month View */}
        {viewMode === 'month' ? (
          <SurfaceCard padding="md">
            <CalendarDayView
              selectedDateIso={selectedDateIso}
              todayIso={now.isoDate}
              tasks={data.tasks}
              milestones={data.milestones}
              subjectById={data.subjectById}
              projectById={data.projectById}
              subtasksByTaskId={data.subtasksByTaskId}
              era={era}
              onToggleComplete={(task) => void toggleTaskCompleted(task.id)}
              onOpenTaskDetail={(task) => setDetailTaskId(task.id)}
              onEditTask={(task) =>
                setTaskModal({ open: true, mode: 'edit', task })
              }
              onDeleteTask={(task) => setTaskToDelete(task)}
              onAddTaskForDate={handleAddTaskForDate}
            />
          </SurfaceCard>
        ) : null}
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
