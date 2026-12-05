import { useState, type FormEvent } from 'react';
import { Plus, SlidersHorizontal } from 'lucide-react';
import { createTask } from '@/database';
import type { CalendarEra, Subject, TaskPriority } from '@/types';
import { formatThaiDate, TASK_PRIORITY_OPTIONS } from '@/utils';
import { SurfaceCard } from '@/components/ui';
import type { TaskFormPreset } from './TaskFormModal';

export interface QuickAddTaskCardProps {
  subjects: Subject[];
  defaultDueDate: string;
  era: CalendarEra;
  onExpandFullForm: (preset: TaskFormPreset) => void;
}

export function QuickAddTaskCard({
  subjects,
  defaultDueDate,
  era,
  onExpandFullForm,
}: QuickAddTaskCardProps) {
  const [title, setTitle] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [dueDate, setDueDate] = useState(defaultDueDate);
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleQuickAdd = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('กรุณาระบุชื่องาน');
      return;
    }

    setIsSubmitting(true);
    try {
      await createTask({
        title: trimmedTitle,
        subjectId: subjectId || undefined,
        dueDate: dueDate || undefined,
        priority,
      });
      setTitle('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถเพิ่มงานได้');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SurfaceCard padding="md" aria-labelledby="quick-add-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2
            id="quick-add-heading"
            className="text-sm font-semibold text-ink-primary sm:text-base"
          >
            เพิ่มงานด่วน (Quick Add)
          </h2>
          <p className="text-xs text-ink-muted">
            กรอกชื่องาน รายวิชา กำหนดส่ง และความสำคัญ แล้วกดเพิ่มได้ทันที
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            onExpandFullForm({
              title,
              subjectId: subjectId || undefined,
              dueDate: dueDate || undefined,
              priority,
            })
          }
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-border-subtle bg-surface-subtle px-3 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink-primary"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          <span>ตัวเลือกเพิ่มเติม</span>
        </button>
      </div>

      <form
        onSubmit={(e) => void handleQuickAdd(e)}
        className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12"
      >
        <div className="sm:col-span-2 lg:col-span-4">
          <label htmlFor="quick-add-title" className="sr-only">
            ชื่องาน
          </label>
          <input
            id="quick-add-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="พิมพ์ชื่องานหรือการบ้าน..."
            className="min-h-[44px] w-full rounded-xl border border-border bg-surface px-3.5 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent"
          />
        </div>

        <div className="lg:col-span-3">
          <label htmlFor="quick-add-subject" className="sr-only">
            รายวิชา
          </label>
          <select
            id="quick-add-subject"
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            aria-label="เลือกรายวิชา"
            className="min-h-[44px] w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink-primary focus:border-accent"
          >
            <option value="">ไม่ระบุรายวิชา</option>
            {subjects.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.code ? `${subject.code} · ` : ''}
                {subject.name}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="quick-add-due" className="sr-only">
            กำหนดส่ง
          </label>
          <input
            id="quick-add-due"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            aria-label="วันครบกำหนดส่ง"
            className="min-h-[44px] w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink-primary focus:border-accent"
          />
          {dueDate ? (
            <p className="mt-1 px-1 text-[11px] text-accent">
              ส่ง {formatThaiDate(dueDate, { style: 'short', era })}
            </p>
          ) : null}
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="quick-add-priority" className="sr-only">
            ความสำคัญ
          </label>
          <select
            id="quick-add-priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority)}
            aria-label="ความสำคัญ"
            className="min-h-[44px] w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink-primary focus:border-accent"
          >
            {TASK_PRIORITY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                สำคัญ{opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2 lg:col-span-1">
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-accent px-3.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="lg:hidden">เพิ่มงาน</span>
          </button>
        </div>
      </form>

      {error ? (
        <p
          role="alert"
          className="mt-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
        >
          {error}
        </p>
      ) : null}
    </SurfaceCard>
  );
}
