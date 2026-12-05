import { useEffect, useState, type FormEvent } from 'react';
import { createProject, updateProject } from '@/database';
import type {
  CalendarEra,
  PastelColorKey,
  Project,
  ProjectStatus,
  Semester,
  Subject,
  TaskPriority,
} from '@/types';
import {
  cn,
  formatThaiDate,
  PASTEL_PALETTE_LIST,
  PROJECT_STATUS_OPTIONS,
  TASK_PRIORITY_OPTIONS,
} from '@/utils';
import { Modal } from '@/components/ui';

export interface ProjectFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'create' | 'edit';
  initialProject?: Project;
  subjects: Subject[];
  semesters: Semester[];
  era: CalendarEra;
  onSaved?: (project: Project) => void;
}

export function ProjectFormModal({
  isOpen,
  onClose,
  mode,
  initialProject,
  subjects,
  semesters,
  era,
  onSaved,
}: ProjectFormModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [semesterId, setSemesterId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('active');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [color, setColor] = useState<PastelColorKey>('sage');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    setError(null);
    if (mode === 'edit' && initialProject) {
      setTitle(initialProject.title);
      setDescription(initialProject.description ?? '');
      setSubjectId(initialProject.subjectId ?? '');
      setSemesterId(initialProject.semesterId ?? '');
      setStartDate(initialProject.startDate ?? '');
      setDueDate(initialProject.dueDate ?? '');
      setStatus(initialProject.status);
      setPriority(initialProject.priority);
      setColor(initialProject.color ?? 'sage');
    } else {
      const currentSem = semesters.find((s) => s.isCurrent && !s.isArchived);
      setTitle('');
      setDescription('');
      setSubjectId('');
      setSemesterId(currentSem?.id ?? '');
      setStartDate('');
      setDueDate('');
      setStatus('active');
      setPriority('medium');
      setColor('sage');
    }
  }, [isOpen, mode, initialProject, semesters]);

  const handleSubjectChange = (nextSubjectId: string) => {
    setSubjectId(nextSubjectId);
    if (!nextSubjectId) {
      return;
    }
    const sub = subjects.find((s) => s.id === nextSubjectId);
    if (sub) {
      if (sub.semesterId && !semesterId) {
        setSemesterId(sub.semesterId);
      }
      if (mode === 'create') {
        setColor(sub.color);
      }
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('กรุณาระบุชื่อโปรเจกต์');
      return;
    }
    if (startDate && dueDate && startDate > dueDate) {
      setError('วันเริ่มต้นโปรเจกต์ต้องไม่หลังวันครบกำหนดส่ง');
      return;
    }

    setIsSubmitting(true);
    try {
      let saved: Project;
      if (mode === 'edit' && initialProject) {
        saved = await updateProject(initialProject.id, {
          title: trimmedTitle,
          description: description.trim() ? description : null,
          subjectId: subjectId || null,
          semesterId: semesterId || null,
          startDate: startDate || null,
          dueDate: dueDate || null,
          status,
          priority,
          color,
        });
      } else {
        saved = await createProject({
          title: trimmedTitle,
          description: description || undefined,
          subjectId: subjectId || undefined,
          semesterId: semesterId || undefined,
          startDate: startDate || undefined,
          dueDate: dueDate || undefined,
          status,
          priority,
          color,
        });
      }
      onSaved?.(saved);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกโปรเจกต์ได้',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={mode === 'edit' ? 'แก้ไขโปรเจกต์' : 'สร้างโปรเจกต์ใหม่'}
      subtitle="บันทึกลงใน IndexedDB ในเครื่องอัตโนมัติ"
      maxWidthClass="sm:max-w-xl"
      disableClose={isSubmitting}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div>
          <label
            htmlFor="project-form-title"
            className="block text-xs font-medium text-ink-secondary sm:text-sm"
          >
            ชื่อโปรเจกต์ <span className="text-rose-600">*</span>
          </label>
          <input
            id="project-form-title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="เช่น โครงงานพัฒนาเว็บแอปพลิเคชัน"
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3.5 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="project-form-subject"
              className="block text-xs font-medium text-ink-secondary sm:text-sm"
            >
              รายวิชา <span className="text-xs font-normal text-ink-muted">(ไม่บังคับ)</span>
            </label>
            <select
              id="project-form-subject"
              value={subjectId}
              onChange={(e) => handleSubjectChange(e.target.value)}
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
              htmlFor="project-form-semester"
              className="block text-xs font-medium text-ink-secondary sm:text-sm"
            >
              ภาคการศึกษา <span className="text-xs font-normal text-ink-muted">(ไม่บังคับ)</span>
            </label>
            <select
              id="project-form-semester"
              value={semesterId}
              onChange={(e) => setSemesterId(e.target.value)}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink-primary focus:border-accent"
            >
              <option value="">ไม่ระบุภาคการศึกษา</option>
              {semesters.map((sem) => (
                <option key={sem.id} value={sem.id}>
                  {sem.name}
                  {sem.isCurrent ? ' (ปัจจุบัน)' : sem.isArchived ? ' (คลังเก็บ)' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="project-form-status"
              className="block text-xs font-medium text-ink-secondary sm:text-sm"
            >
              สถานะ
            </label>
            <select
              id="project-form-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as ProjectStatus)}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink-primary focus:border-accent"
            >
              {PROJECT_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="project-form-priority"
              className="block text-xs font-medium text-ink-secondary sm:text-sm"
            >
              ความสำคัญ
            </label>
            <select
              id="project-form-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink-primary focus:border-accent"
            >
              {TASK_PRIORITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  สำคัญ{opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="project-form-start"
              className="block text-xs font-medium text-ink-secondary sm:text-sm"
            >
              วันเริ่มต้น
            </label>
            <input
              id="project-form-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3.5 text-sm text-ink-primary focus:border-accent"
            />
            {startDate ? (
              <p className="mt-1 text-xs text-accent">
                {formatThaiDate(startDate, { style: 'medium', era })}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="project-form-due"
              className="block text-xs font-medium text-ink-secondary sm:text-sm"
            >
              วันครบกำหนดส่ง
            </label>
            <input
              id="project-form-due"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3.5 text-sm text-ink-primary focus:border-accent"
            />
            {dueDate ? (
              <p className="mt-1 text-xs text-accent">
                {formatThaiDate(dueDate, { style: 'medium', era })}
              </p>
            ) : null}
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-ink-secondary sm:text-sm">
            สีประจำโปรเจกต์
          </span>
          <div className="mt-2 flex flex-wrap gap-2">
            {PASTEL_PALETTE_LIST.map((token) => (
              <button
                key={token.key}
                type="button"
                onClick={() => setColor(token.key)}
                aria-pressed={color === token.key}
                className={cn(
                  'inline-flex min-h-[38px] items-center gap-2 rounded-xl border px-3 text-xs font-medium transition-all',
                  color === token.key
                    ? 'border-ink-primary/40 ring-2 ring-accent/25'
                    : 'border-border-subtle hover:border-border',
                )}
                style={{ backgroundColor: token.bg, color: token.text }}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: token.dot }}
                  aria-hidden="true"
                />
                <span>{token.labelTh}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <label
            htmlFor="project-form-description"
            className="block text-xs font-medium text-ink-secondary sm:text-sm"
          >
            รายละเอียดโปรเจกต์
          </label>
          <textarea
            id="project-form-description"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="ขอบเขต เป้าหมาย หรือสมาชิกกลุ่ม..."
            className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent"
          />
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
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border bg-surface px-4 text-sm font-medium text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-accent px-5 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-60"
          >
            {isSubmitting
              ? 'กำลังบันทึก...'
              : mode === 'edit'
                ? 'บันทึกการแก้ไข'
                : 'สร้างโปรเจกต์'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
