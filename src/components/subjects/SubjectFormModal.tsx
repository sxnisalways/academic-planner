import { useEffect, useState, type FormEvent } from 'react';
import { createSubject, updateSubject } from '@/database';
import type { PastelColorKey, Semester, Subject } from '@/types';
import { cn, PASTEL_PALETTE_LIST } from '@/utils';
import { Modal } from '@/components/ui';

export interface SubjectFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'create' | 'edit';
  initialSubject?: Subject;
  defaultSemesterId?: string;
  activeSemesters: Semester[];
  archivedSemesters: Semester[];
}

export function SubjectFormModal({
  isOpen,
  onClose,
  mode,
  initialSubject,
  defaultSemesterId,
  activeSemesters,
  archivedSemesters,
}: SubjectFormModalProps) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [semesterId, setSemesterId] = useState('');
  const [color, setColor] = useState<PastelColorKey>('sage');
  const [instructor, setInstructor] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    setError(null);
    if (mode === 'edit' && initialSubject) {
      setName(initialSubject.name);
      setCode(initialSubject.code ?? '');
      setSemesterId(
        initialSubject.semesterId ??
          defaultSemesterId ??
          activeSemesters[0]?.id ??
          '',
      );
      setColor(initialSubject.color);
      setInstructor(initialSubject.instructor ?? '');
      setNotes(initialSubject.notes ?? '');
    } else {
      setName('');
      setCode('');
      setSemesterId(defaultSemesterId ?? activeSemesters[0]?.id ?? '');
      setColor('sage');
      setInstructor('');
      setNotes('');
    }
  }, [isOpen, mode, initialSubject, defaultSemesterId, activeSemesters]);

  const currentArchivedSemester =
    mode === 'edit' && initialSubject?.semesterId
      ? archivedSemesters.find((s) => s.id === initialSubject.semesterId)
      : undefined;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('กรุณาระบุชื่อรายวิชา');
      return;
    }
    if (!semesterId) {
      setError('กรุณาเลือกภาคการศึกษา');
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === 'edit' && initialSubject) {
        await updateSubject(initialSubject.id, {
          name: trimmedName,
          code,
          semesterId,
          color,
          instructor,
          notes,
        });
      } else {
        await createSubject({
          name: trimmedName,
          code,
          semesterId,
          color,
          instructor,
          notes,
        });
      }
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกรายวิชาได้',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={mode === 'edit' ? 'แก้ไขรายวิชา' : 'เพิ่มรายวิชาใหม่'}
      subtitle="บันทึกลงใน IndexedDB ในเครื่องอัตโนมัติ"
      disableClose={isSubmitting}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div>
          <label
            htmlFor="subject-name"
            className="block text-xs font-medium text-ink-secondary sm:text-sm"
          >
            ชื่อรายวิชา <span className="text-rose-600">*</span>
          </label>
          <input
            id="subject-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="เช่น โครงสร้างข้อมูลและอัลกอริทึม"
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="subject-code"
              className="block text-xs font-medium text-ink-secondary sm:text-sm"
            >
              รหัสวิชา <span className="text-xs font-normal text-ink-muted">(ไม่บังคับ)</span>
            </label>
            <input
              id="subject-code"
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="เช่น CS101"
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent"
            />
          </div>

          <div>
            <label
              htmlFor="subject-semester"
              className="block text-xs font-medium text-ink-secondary sm:text-sm"
            >
              ภาคการศึกษา <span className="text-rose-600">*</span>
            </label>
            <select
              id="subject-semester"
              required
              value={semesterId}
              onChange={(e) => setSemesterId(e.target.value)}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-ink-primary focus:border-accent"
            >
              <option value="" disabled>
                เลือกภาคการศึกษา
              </option>
              {activeSemesters.map((semester) => (
                <option key={semester.id} value={semester.id}>
                  {semester.name}
                  {semester.isCurrent ? ' (ปัจจุบัน)' : ''}
                </option>
              ))}
              {currentArchivedSemester ? (
                <optgroup label="ภาคการศึกษาในคลังเก็บ">
                  <option value={currentArchivedSemester.id}>
                    {currentArchivedSemester.name} (เก็บเข้าคลัง)
                  </option>
                </optgroup>
              ) : null}
            </select>
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-ink-secondary sm:text-sm">
            สีประจำรายวิชา
          </span>
          <div className="mt-2 flex flex-wrap gap-2">
            {PASTEL_PALETTE_LIST.map((token) => {
              const isSelected = color === token.key;
              return (
                <button
                  key={token.key}
                  type="button"
                  onClick={() => setColor(token.key)}
                  aria-pressed={isSelected}
                  className={cn(
                    'inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3 text-xs font-medium transition-all',
                    isSelected
                      ? 'border-ink-primary/40 ring-2 ring-accent/25'
                      : 'border-border-subtle hover:border-border',
                  )}
                  style={{
                    backgroundColor: token.bg,
                    color: token.text,
                  }}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: token.dot }}
                    aria-hidden="true"
                  />
                  <span>{token.labelTh}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label
            htmlFor="subject-instructor"
            className="block text-xs font-medium text-ink-secondary sm:text-sm"
          >
            อาจารย์ผู้สอน <span className="text-xs font-normal text-ink-muted">(ไม่บังคับ)</span>
          </label>
          <input
            id="subject-instructor"
            type="text"
            value={instructor}
            onChange={(e) => setInstructor(e.target.value)}
            placeholder="เช่น อ.สมชาย ใจดี"
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent"
          />
        </div>

        <div>
          <label
            htmlFor="subject-notes"
            className="block text-xs font-medium text-ink-secondary sm:text-sm"
          >
            บันทึกเพิ่มเติม <span className="text-xs font-normal text-ink-muted">(ไม่บังคับ)</span>
          </label>
          <textarea
            id="subject-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="เช่น ห้องเรียน ตึก 3 ชั้น 4 · สัดส่วนคะแนนสอบ 40%"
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
                : 'เพิ่มรายวิชา'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
