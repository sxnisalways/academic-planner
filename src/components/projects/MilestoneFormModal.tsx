import { useEffect, useState, type FormEvent } from 'react';
import { createMilestone, updateMilestone } from '@/database';
import type { CalendarEra, Milestone, MilestoneStatus } from '@/types';
import { formatThaiDate, MILESTONE_STATUS_OPTIONS } from '@/utils';
import { Modal } from '@/components/ui';

export interface MilestoneFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'create' | 'edit';
  projectId: string;
  initialMilestone?: Milestone;
  era: CalendarEra;
}

export function MilestoneFormModal({
  isOpen,
  onClose,
  mode,
  projectId,
  initialMilestone,
  era,
}: MilestoneFormModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [status, setStatus] = useState<MilestoneStatus>('pending');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    setError(null);
    if (mode === 'edit' && initialMilestone) {
      setTitle(initialMilestone.title);
      setDescription(initialMilestone.description ?? '');
      setDueDate(initialMilestone.dueDate ?? '');
      setStatus(initialMilestone.status);
    } else {
      setTitle('');
      setDescription('');
      setDueDate('');
      setStatus('pending');
    }
  }, [isOpen, mode, initialMilestone]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('กรุณาระบุชื่อไมล์สโตน');
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === 'edit' && initialMilestone) {
        await updateMilestone(initialMilestone.id, {
          title: trimmedTitle,
          description: description.trim() ? description : null,
          dueDate: dueDate || null,
          status,
        });
      } else {
        await createMilestone({
          projectId,
          title: trimmedTitle,
          description: description || undefined,
          dueDate: dueDate || undefined,
          status,
        });
      }
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกไมล์สโตนได้',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={mode === 'edit' ? 'แก้ไขไมล์สโตน' : 'เพิ่มไมล์สโตนใหม่'}
      subtitle="กำหนดเป้าหมายย่อยและวันครบกำหนดของโปรเจกต์"
      maxWidthClass="sm:max-w-md"
      disableClose={isSubmitting}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div>
          <label
            htmlFor="milestone-form-title"
            className="block text-xs font-medium text-ink-secondary sm:text-sm"
          >
            ชื่อไมล์สโตน <span className="text-rose-600">*</span>
          </label>
          <input
            id="milestone-form-title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="เช่น ส่งบทที่ 1–3 หรือ ทดสอบระบบ"
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3.5 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="milestone-form-due"
              className="block text-xs font-medium text-ink-secondary sm:text-sm"
            >
              วันครบกำหนด
            </label>
            <input
              id="milestone-form-due"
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

          <div>
            <label
              htmlFor="milestone-form-status"
              className="block text-xs font-medium text-ink-secondary sm:text-sm"
            >
              สถานะ
            </label>
            <select
              id="milestone-form-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as MilestoneStatus)}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink-primary focus:border-accent"
            >
              {MILESTONE_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="milestone-form-description"
            className="block text-xs font-medium text-ink-secondary sm:text-sm"
          >
            รายละเอียดเพิ่มเติม
          </label>
          <textarea
            id="milestone-form-description"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="สิ่งที่ต้องส่งมอบในระยะนี้..."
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
                : 'เพิ่มไมล์สโตน'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
