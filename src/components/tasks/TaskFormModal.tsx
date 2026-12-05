import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { createTask, updateTask } from '@/database';
import type {
  CalendarEra,
  Milestone,
  Project,
  Subject,
  Task,
  TaskCategory,
  TaskLink,
  TaskPriority,
  TaskStatus,
} from '@/types';
import {
  formatThaiDate,
  TASK_CATEGORY_OPTIONS,
  TASK_PRIORITY_OPTIONS,
  TASK_STATUS_OPTIONS,
} from '@/utils';
import { Modal } from '@/components/ui';

export interface TaskFormPreset {
  title?: string;
  subjectId?: string;
  projectId?: string;
  milestoneId?: string;
  category?: TaskCategory;
  priority?: TaskPriority;
  status?: TaskStatus;
  scheduledDate?: string;
  dueDate?: string;
  dueTime?: string;
}

export interface TaskFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'create' | 'edit';
  initialTask?: Task;
  preset?: TaskFormPreset;
  subjects: Subject[];
  projects: Project[];
  milestones: Milestone[];
  era: CalendarEra;
  onSaved?: (task: Task) => void;
}

export function TaskFormModal({
  isOpen,
  onClose,
  mode,
  initialTask,
  preset,
  subjects,
  projects,
  milestones,
  era,
  onSaved,
}: TaskFormModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [milestoneId, setMilestoneId] = useState('');
  const [category, setCategory] = useState<TaskCategory>('homework');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [scheduledDate, setScheduledDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('');
  const [estimatedMinutes, setEstimatedMinutes] = useState('');
  const [links, setLinks] = useState<TaskLink[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    setError(null);

    if (mode === 'edit' && initialTask) {
      setTitle(initialTask.title);
      setDescription(initialTask.description ?? '');
      setSubjectId(initialTask.subjectId ?? '');
      setProjectId(initialTask.projectId ?? '');
      setMilestoneId(initialTask.milestoneId ?? '');
      setCategory(
        initialTask.category === 'assignment'
          ? 'report'
          : initialTask.category === 'project_task'
            ? 'project'
            : initialTask.category,
      );
      setPriority(initialTask.priority);
      setStatus(initialTask.status);
      setScheduledDate(initialTask.scheduledDate ?? '');
      setDueDate(initialTask.dueDate ?? '');
      setDueTime(initialTask.dueTime ?? '');
      setEstimatedMinutes(
        initialTask.estimatedMinutes !== undefined
          ? String(initialTask.estimatedMinutes)
          : '',
      );
      setLinks(initialTask.links ? initialTask.links.map((l) => ({ ...l })) : []);
    } else {
      setTitle(preset?.title ?? '');
      setDescription('');
      setSubjectId(preset?.subjectId ?? '');
      setProjectId(preset?.projectId ?? '');
      setMilestoneId(preset?.milestoneId ?? '');
      setCategory(preset?.category ?? 'homework');
      setPriority(preset?.priority ?? 'medium');
      setStatus(preset?.status ?? 'todo');
      setScheduledDate(preset?.scheduledDate ?? '');
      setDueDate(preset?.dueDate ?? '');
      setDueTime(preset?.dueTime ?? '');
      setEstimatedMinutes('');
      setLinks([]);
    }
  }, [isOpen, mode, initialTask, preset]);

  const availableMilestones = projectId
    ? milestones.filter((m) => m.projectId === projectId)
    : [];

  const handleProjectChange = (nextProjectId: string) => {
    setProjectId(nextProjectId);
    if (!nextProjectId) {
      setMilestoneId('');
      return;
    }
    const stillValid = milestones.some(
      (m) => m.id === milestoneId && m.projectId === nextProjectId,
    );
    if (!stillValid) {
      setMilestoneId('');
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('กรุณาระบุชื่องาน');
      return;
    }

    const parsedMinutes =
      estimatedMinutes.trim().length > 0
        ? Number(estimatedMinutes)
        : undefined;
    if (
      parsedMinutes !== undefined &&
      (!Number.isFinite(parsedMinutes) || parsedMinutes < 0)
    ) {
      setError('เวลาโดยประมาณต้องเป็นตัวเลขที่มากกว่าหรือเท่ากับ 0');
      return;
    }

    setIsSubmitting(true);
    try {
      let saved: Task;
      if (mode === 'edit' && initialTask) {
        saved = await updateTask(initialTask.id, {
          title: trimmedTitle,
          description: description.trim() ? description : null,
          subjectId: subjectId || null,
          projectId: projectId || null,
          milestoneId: projectId && milestoneId ? milestoneId : null,
          category,
          priority,
          status,
          scheduledDate: scheduledDate || null,
          dueDate: dueDate || null,
          dueTime: dueTime || null,
          estimatedMinutes: parsedMinutes ?? null,
          links: links.length > 0 ? links : null,
        });
      } else {
        saved = await createTask({
          title: trimmedTitle,
          description: description || undefined,
          subjectId: subjectId || undefined,
          projectId: projectId || undefined,
          milestoneId: projectId && milestoneId ? milestoneId : undefined,
          category,
          priority,
          status,
          scheduledDate: scheduledDate || undefined,
          dueDate: dueDate || undefined,
          dueTime: dueTime || undefined,
          estimatedMinutes: parsedMinutes,
          links: links.length > 0 ? links : undefined,
        });
      }
      onSaved?.(saved);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกงานได้');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={mode === 'edit' ? 'แก้ไขงาน / กิจกรรม' : 'สร้างงาน / กิจกรรมใหม่'}
      subtitle="บันทึกลงใน IndexedDB ในเครื่องอัตโนมัติ"
      maxWidthClass="sm:max-w-xl"
      disableClose={isSubmitting}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div>
          <label
            htmlFor="task-form-title"
            className="block text-xs font-medium text-ink-secondary sm:text-sm"
          >
            ชื่องาน / กิจกรรม <span className="text-rose-600">*</span>
          </label>
          <input
            id="task-form-title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="เช่น สอบกลางภาค, แล็บปฏิบัติการ, หรือ แบบฝึกหัดบทที่ 5"
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="task-form-category"
              className="block text-xs font-medium text-ink-secondary sm:text-sm"
            >
              ประเภท
            </label>
            <select
              id="task-form-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as TaskCategory)}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink-primary focus:border-accent"
            >
              {TASK_CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="task-form-priority"
              className="block text-xs font-medium text-ink-secondary sm:text-sm"
            >
              ความสำคัญ
            </label>
            <select
              id="task-form-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink-primary focus:border-accent"
            >
              {TASK_PRIORITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="task-form-status"
              className="block text-xs font-medium text-ink-secondary sm:text-sm"
            >
              สถานะ
            </label>
            <select
              id="task-form-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as TaskStatus)}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink-primary focus:border-accent"
            >
              {TASK_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="task-form-subject"
              className="block text-xs font-medium text-ink-secondary sm:text-sm"
            >
              รายวิชา
            </label>
            <select
              id="task-form-subject"
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink-primary focus:border-accent"
            >
              <option value="">ไม่ระบุรายวิชา</option>
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.code ? `${sub.code} · ` : ''}
                  {sub.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="task-form-project"
              className="block text-xs font-medium text-ink-secondary sm:text-sm"
            >
              โปรเจกต์
            </label>
            <select
              id="task-form-project"
              value={projectId}
              onChange={(e) => handleProjectChange(e.target.value)}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink-primary focus:border-accent"
            >
              <option value="">ไม่เชื่อมโยงโปรเจกต์</option>
              {projects.map((proj) => (
                <option key={proj.id} value={proj.id}>
                  {proj.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        {projectId && availableMilestones.length > 0 ? (
          <div>
            <label
              htmlFor="task-form-milestone"
              className="block text-xs font-medium text-ink-secondary sm:text-sm"
            >
              ไมล์สโตนในโปรเจกต์
            </label>
            <select
              id="task-form-milestone"
              value={milestoneId}
              onChange={(e) => setMilestoneId(e.target.value)}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink-primary focus:border-accent"
            >
              <option value="">ไม่ระบุไมล์สโตน</option>
              {availableMilestones.map((ms) => (
                <option key={ms.id} value={ms.id}>
                  {ms.title}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-border-subtle bg-surface-subtle/35 p-3">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="task-form-scheduled"
                className="block text-xs font-semibold text-ink-primary sm:text-sm"
              >
                วันที่จัดกิจกรรม / วันวางแผนทำ
              </label>
              {scheduledDate ? (
                <button
                  type="button"
                  onClick={() => setScheduledDate('')}
                  aria-label="ล้างวันที่จัดกิจกรรม / วางแผนทำ"
                  className="text-xs font-medium text-rose-700 hover:underline"
                >
                  ล้างวันที่
                </button>
              ) : null}
            </div>
            <p className="mt-0.5 text-[11px] text-ink-muted">
              เช่น วันสอบ วันเรียนแล็บ หรือวันที่ตั้งใจทำ (ไม่บังคับ)
            </p>
            <input
              id="task-form-scheduled"
              type="date"
              value={scheduledDate}
              onChange={(e) => setScheduledDate(e.target.value)}
              className="mt-2 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-ink-primary focus:border-accent"
            />
            {scheduledDate ? (
              <p className="mt-1 text-xs text-accent">
                {formatThaiDate(scheduledDate, { style: 'medium', era })}
              </p>
            ) : null}
          </div>

          <div className="rounded-xl border border-border-subtle bg-surface-subtle/35 p-3">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="task-form-due"
                className="block text-xs font-semibold text-ink-primary sm:text-sm"
              >
                วันครบกำหนดส่ง (Deadline)
              </label>
              {dueDate ? (
                <button
                  type="button"
                  onClick={() => setDueDate('')}
                  aria-label="ล้างวันครบกำหนดส่ง"
                  className="text-xs font-medium text-rose-700 hover:underline"
                >
                  ล้างกำหนดส่ง
                </button>
              ) : null}
            </div>
            <p className="mt-0.5 text-[11px] text-ink-muted">
              ใช้เฉพาะงานที่ต้องส่ง — ปล่อยว่างได้สำหรับกิจกรรมหรือวันสอบ
            </p>
            <input
              id="task-form-due"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="mt-2 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-ink-primary focus:border-accent"
            />
            {dueDate ? (
              <p className="mt-1 text-xs text-accent">
                {formatThaiDate(dueDate, { style: 'medium', era })}
              </p>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="task-form-due-time"
                className="block text-xs font-medium text-ink-secondary sm:text-sm"
              >
                เวลา <span className="text-xs font-normal text-ink-muted">(ไม่บังคับ)</span>
              </label>
              {dueTime ? (
                <button
                  type="button"
                  onClick={() => setDueTime('')}
                  aria-label="ล้างเวลากำหนดส่ง"
                  className="text-xs font-medium text-rose-700 hover:underline"
                >
                  ล้างเวลา
                </button>
              ) : null}
            </div>
            <input
              id="task-form-due-time"
              type="time"
              value={dueTime}
              onChange={(e) => setDueTime(e.target.value)}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-ink-primary focus:border-accent"
            />
          </div>

          <div>
            <label
              htmlFor="task-form-minutes"
              className="block text-xs font-medium text-ink-secondary sm:text-sm"
            >
              เวลาโดยประมาณ (นาที)
            </label>
            <input
              id="task-form-minutes"
              type="number"
              inputMode="numeric"
              min={0}
              value={estimatedMinutes}
              onChange={(e) => setEstimatedMinutes(e.target.value)}
              placeholder="เช่น 60"
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="task-form-description"
            className="block text-xs font-medium text-ink-secondary sm:text-sm"
          >
            รายละเอียด / บันทึกเพิ่มเติม
          </label>
          <textarea
            id="task-form-description"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="จดรายละเอียด ขอบเขตงาน หรือคำแนะนำจากอาจารย์..."
            className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent"
          />
        </div>

        {/* Optional Links */}
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-ink-secondary sm:text-sm">
              ลิงก์เอกสาร / แหล่งอ้างอิง
            </span>
            <button
              type="button"
              onClick={() => setLinks((prev) => [...prev, { label: '', url: '' }])}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-border-subtle bg-surface-subtle px-2.5 text-xs font-medium text-accent hover:bg-surface-muted"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>เพิ่มลิงก์</span>
            </button>
          </div>

          {links.length > 0 ? (
            <div className="mt-2 space-y-2">
              {links.map((link, index) => (
                <div
                  key={index}
                  className="grid grid-cols-1 gap-2 rounded-xl border border-border-subtle bg-surface-subtle/40 p-2.5 sm:grid-cols-[1fr_1.4fr_auto]"
                >
                  <input
                    type="text"
                    placeholder="ชื่อเรียก (เช่น สไลด์)"
                    value={link.label ?? ''}
                    onChange={(e) =>
                      setLinks((prev) =>
                        prev.map((item, i) =>
                          i === index ? { ...item, label: e.target.value } : item,
                        ),
                      )
                    }
                    className="min-h-[40px] rounded-lg border border-border bg-surface px-3 text-xs text-ink-primary placeholder:text-ink-muted"
                  />
                  <input
                    type="url"
                    placeholder="https://..."
                    value={link.url}
                    onChange={(e) =>
                      setLinks((prev) =>
                        prev.map((item, i) =>
                          i === index ? { ...item, url: e.target.value } : item,
                        ),
                      )
                    }
                    className="min-h-[40px] rounded-lg border border-border bg-surface px-3 text-xs text-ink-primary placeholder:text-ink-muted"
                  />
                  <button
                    type="button"
                    aria-label="ลบลิงก์"
                    onClick={() =>
                      setLinks((prev) => prev.filter((_, i) => i !== index))
                    }
                    className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-ink-muted hover:bg-rose-50 hover:text-rose-700"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        {error ? (
          <p
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
          >
            {error}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border bg-surface px-4 text-sm font-medium text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink-primary disabled:opacity-50"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-accent px-5 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
          >
            {isSubmitting
              ? 'กำลังบันทึก...'
              : mode === 'edit'
                ? 'บันทึกการแก้ไข'
                : 'เพิ่มงาน'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
