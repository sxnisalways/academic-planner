import { useMemo, useState } from 'react';
import { ListTodo, Plus, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import { toggleTaskCompleted } from '@/database';
import type { AcademicDataState } from '@/hooks';
import type {
  CalendarEra,
  Task,
  TaskCategory,
  TaskPriority,
  TaskStatus,
} from '@/types';
import {
  cn,
  createDefaultTaskFilterState,
  filterAndSortTasks,
  formatThaiDate,
  isTaskOverdue,
  TASK_CATEGORY_OPTIONS,
  TASK_PRIORITY_OPTIONS,
  TASK_STATUS_OPTIONS,
  type BangkokNowParts,
  type TaskFilterState,
  type TaskPresetFilter,
  type TaskSortBy,
} from '@/utils';
import { PageHeader } from '@/components/layout';
import { TaskDetailModal, TaskFormModal, TaskRowItem } from '@/components/tasks';
import { Badge, EmptyState, SurfaceCard } from '@/components/ui';

export interface AllTasksPageProps {
  now: BangkokNowParts;
  era: CalendarEra;
  data: AcademicDataState;
}

type TaskModalState =
  | { open: false }
  | { open: true; mode: 'create' }
  | { open: true; mode: 'edit'; task: Task };

export function AllTasksPage({ now, era, data }: AllTasksPageProps) {
  const [filters, setFilters] = useState<TaskFilterState>(
    createDefaultTaskFilterState,
  );
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [taskModal, setTaskModal] = useState<TaskModalState>({ open: false });
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null);

  const presetCounts = useMemo(() => {
    const total = data.tasks.length;
    let today = 0;
    let upcoming = 0;
    let overdue = 0;
    let completed = 0;

    for (const task of data.tasks) {
      if (task.status === 'done') {
        completed += 1;
        continue;
      }
      if (task.scheduledDate === now.isoDate || task.dueDate === now.isoDate) {
        today += 1;
      }
      if (task.dueDate && task.dueDate >= now.isoDate) {
        upcoming += 1;
      }
      if (isTaskOverdue(task, now.isoDate)) {
        overdue += 1;
      }
    }

    return { all: total, today, upcoming, overdue, completed };
  }, [data.tasks, now.isoDate]);

  const filteredTasks = useMemo(
    () => filterAndSortTasks(data.tasks, filters, now.isoDate),
    [data.tasks, filters, now.isoDate],
  );

  const hasActiveFilters = useMemo(() => {
    const d = createDefaultTaskFilterState();
    return (
      filters.preset !== d.preset ||
      filters.searchQuery.trim().length > 0 ||
      filters.subjectId !== d.subjectId ||
      filters.projectId !== d.projectId ||
      filters.status !== d.status ||
      filters.priority !== d.priority ||
      filters.category !== d.category ||
      filters.dateFrom !== '' ||
      filters.dateTo !== '' ||
      filters.sortBy !== d.sortBy
    );
  }, [filters]);

  const detailTask = detailTaskId
    ? data.tasks.find((t) => t.id === detailTaskId) ?? null
    : null;

  const presets: Array<{
    id: TaskPresetFilter;
    label: string;
    count: number;
  }> = [
    { id: 'all', label: 'ทั้งหมด', count: presetCounts.all },
    { id: 'today', label: 'วันนี้', count: presetCounts.today },
    { id: 'upcoming', label: 'ใกล้ถึงกำหนด', count: presetCounts.upcoming },
    { id: 'overdue', label: 'เลยกำหนด', count: presetCounts.overdue },
    { id: 'completed', label: 'เสร็จแล้ว', count: presetCounts.completed },
  ];

  return (
    <div>
      <PageHeader
        title="งานทั้งหมด"
        subtitle="รวบรวมการบ้าน รายงาน สอบ โปรเจกต์ และการอ่านหนังสือ พร้อมค้นหาและกรองแบบหลายเงื่อนไข"
        trailing={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="neutral">{filteredTasks.length} รายการ</Badge>
            <button
              type="button"
              onClick={() => setTaskModal({ open: true, mode: 'create' })}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-accent-hover"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>เพิ่มงาน</span>
            </button>
          </div>
        }
      />

      <div className="space-y-5">
        {/* Preset Tabs + Search + Filters */}
        <SurfaceCard padding="md" className="space-y-4">
          {/* Preset Pills */}
          <div
            role="tablist"
            aria-label="ตัวกรองด่วน"
            className="flex flex-wrap gap-2"
          >
            {presets.map((preset) => {
              const active = filters.preset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() =>
                    setFilters((prev) => ({ ...prev, preset: preset.id }))
                  }
                  className={cn(
                    'inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3.5 text-xs font-medium transition-colors sm:text-sm',
                    active
                      ? 'border-accent/30 bg-accent-soft text-accent'
                      : 'border-border-subtle bg-surface-subtle/60 text-ink-secondary hover:bg-surface-muted hover:text-ink-primary',
                  )}
                >
                  <span>{preset.label}</span>
                  <span className="rounded-full bg-surface/85 px-2 py-0.5 text-[11px] tabular-nums text-ink-muted">
                    {preset.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search + Sort + Filter Drawer Toggle */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="ค้นหาชื่องาน"
                value={filters.searchQuery}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    searchQuery: e.target.value,
                  }))
                }
                placeholder="ค้นหาชื่องานหรือรายละเอียด..."
                className="min-h-[44px] w-full rounded-xl border border-border-subtle bg-surface-subtle/50 pr-10 pl-10 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent focus:bg-surface"
              />
              {filters.searchQuery ? (
                <button
                  type="button"
                  onClick={() =>
                    setFilters((prev) => ({ ...prev, searchQuery: '' }))
                  }
                  aria-label="ล้างคำค้นหา"
                  className="absolute top-1/2 right-1.5 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-muted"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="เรียงลำดับ"
                value={filters.sortBy}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    sortBy: e.target.value as TaskSortBy,
                  }))
                }
                className="min-h-[44px] rounded-xl border border-border-subtle bg-surface-subtle/50 px-3 text-xs font-medium text-ink-primary focus:border-accent sm:text-sm"
              >
                <option value="dueDate">เรียงตามกำหนดส่ง</option>
                <option value="priority">เรียงตามความสำคัญ</option>
                <option value="createdAt">เรียงตามวันที่สร้างล่าสุด</option>
              </select>

              <button
                type="button"
                onClick={() => setShowAdvancedFilters((prev) => !prev)}
                aria-expanded={showAdvancedFilters}
                className={cn(
                  'inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-medium transition-colors sm:text-sm',
                  showAdvancedFilters
                    ? 'border-accent/30 bg-accent-soft text-accent'
                    : 'border-border-subtle bg-surface-subtle/60 text-ink-secondary hover:bg-surface-muted',
                )}
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                <span>ตัวกรองละเอียด</span>
              </button>

              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={() => setFilters(createDefaultTaskFilterState())}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border-subtle bg-surface px-3.5 text-xs font-medium text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>ล้างตัวกรอง</span>
                </button>
              ) : null}
            </div>
          </div>

          {/* Multi-filter grid */}
          {showAdvancedFilters ? (
            <div className="grid grid-cols-1 gap-3 border-t border-border-subtle pt-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label
                  htmlFor="filter-subject"
                  className="block text-xs font-medium text-ink-muted"
                >
                  รายวิชา
                </label>
                <select
                  id="filter-subject"
                  value={filters.subjectId}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      subjectId: e.target.value,
                    }))
                  }
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-border bg-surface px-3 text-xs text-ink-primary"
                >
                  <option value="all">ทุกรายวิชา</option>
                  <option value="none">ไม่ระบุรายวิชา</option>
                  {data.subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.code ? `${sub.code} · ` : ''}
                      {sub.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="filter-project"
                  className="block text-xs font-medium text-ink-muted"
                >
                  โปรเจกต์
                </label>
                <select
                  id="filter-project"
                  value={filters.projectId}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      projectId: e.target.value,
                    }))
                  }
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-border bg-surface px-3 text-xs text-ink-primary"
                >
                  <option value="all">ทุกโปรเจกต์</option>
                  <option value="none">ไม่เชื่อมโยงโปรเจกต์</option>
                  {data.projects.map((proj) => (
                    <option key={proj.id} value={proj.id}>
                      {proj.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="filter-status"
                  className="block text-xs font-medium text-ink-muted"
                >
                  สถานะ
                </label>
                <select
                  id="filter-status"
                  value={filters.status}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      status: e.target.value as 'all' | TaskStatus,
                    }))
                  }
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-border bg-surface px-3 text-xs text-ink-primary"
                >
                  <option value="all">ทุกสถานะ</option>
                  {TASK_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="filter-priority"
                  className="block text-xs font-medium text-ink-muted"
                >
                  ความสำคัญ
                </label>
                <select
                  id="filter-priority"
                  value={filters.priority}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      priority: e.target.value as 'all' | TaskPriority,
                    }))
                  }
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-border bg-surface px-3 text-xs text-ink-primary"
                >
                  <option value="all">ทุกระดับ</option>
                  {TASK_PRIORITY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      สำคัญ{opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="filter-category"
                  className="block text-xs font-medium text-ink-muted"
                >
                  ประเภทงาน
                </label>
                <select
                  id="filter-category"
                  value={filters.category}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      category: e.target.value as 'all' | TaskCategory,
                    }))
                  }
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-border bg-surface px-3 text-xs text-ink-primary"
                >
                  <option value="all">ทุกประเภท</option>
                  {TASK_CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="filter-date-from"
                  className="block text-xs font-medium text-ink-muted"
                >
                  ตั้งแต่วันที่
                </label>
                <input
                  id="filter-date-from"
                  type="date"
                  value={filters.dateFrom}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      dateFrom: e.target.value,
                    }))
                  }
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-border bg-surface px-3 text-xs text-ink-primary"
                />
                {filters.dateFrom ? (
                  <p className="mt-0.5 text-[11px] text-accent">
                    {formatThaiDate(filters.dateFrom, { style: 'short', era })}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="filter-date-to"
                  className="block text-xs font-medium text-ink-muted"
                >
                  ถึงวันที่
                </label>
                <input
                  id="filter-date-to"
                  type="date"
                  value={filters.dateTo}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, dateTo: e.target.value }))
                  }
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-border bg-surface px-3 text-xs text-ink-primary"
                />
                {filters.dateTo ? (
                  <p className="mt-0.5 text-[11px] text-accent">
                    {formatThaiDate(filters.dateTo, { style: 'short', era })}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
        </SurfaceCard>

        {/* Task List */}
        {filteredTasks.length === 0 ? (
          <SurfaceCard padding="lg">
            <EmptyState
              icon={<ListTodo className="h-5 w-5" aria-hidden="true" />}
              title={
                data.tasks.length === 0
                  ? 'ยังไม่มีงานที่บันทึกไว้'
                  : 'ไม่พบงานที่ตรงกับเงื่อนไขที่เลือก'
              }
              description={
                data.tasks.length === 0
                  ? 'เริ่มต้นเพิ่มการบ้าน รายงาน สอบ หรือการอ่านหนังสือ เพื่อติดตามกำหนดส่งทั้งหมดได้ที่นี่'
                  : 'ลองปรับเปลี่ยนคำค้นหาหรือล้างตัวกรองเพื่อดูงานทั้งหมด'
              }
              footer={
                hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={() => setFilters(createDefaultTaskFilterState())}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-medium text-ink-primary hover:bg-surface-subtle"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>ล้างตัวกรองทั้งหมด</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setTaskModal({ open: true, mode: 'create' })}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 text-sm font-medium text-white hover:bg-accent-hover"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>เพิ่มงานแรก</span>
                  </button>
                )
              }
            />
          </SurfaceCard>
        ) : (
          <div className="space-y-2.5">
            {filteredTasks.map((task) => (
              <TaskRowItem
                key={task.id}
                task={task}
                subject={
                  task.subjectId ? data.subjectById.get(task.subjectId) : undefined
                }
                project={
                  task.projectId ? data.projectById.get(task.projectId) : undefined
                }
                subtasks={data.subtasksByTaskId.get(task.id)}
                todayIso={now.isoDate}
                era={era}
                onToggleComplete={(t) => void toggleTaskCompleted(t.id)}
                onOpenDetail={(t) => setDetailTaskId(t.id)}
                onEdit={(t) =>
                  setTaskModal({ open: true, mode: 'edit', task: t })
                }
              />
            ))}
          </div>
        )}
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
        subjects={data.subjects}
        projects={data.projects}
        milestones={data.milestones}
        era={era}
      />

      <TaskDetailModal
        task={detailTask}
        onClose={() => setDetailTaskId(null)}
        onEdit={(t) => setTaskModal({ open: true, mode: 'edit', task: t })}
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
    </div>
  );
}
