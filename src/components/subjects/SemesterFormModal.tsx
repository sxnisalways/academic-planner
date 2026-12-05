import { useEffect, useState, type FormEvent } from 'react';
import { createSemester, updateSemester } from '@/database';
import type { CalendarEra, Semester } from '@/types';
import { cn, formatThaiDate } from '@/utils';
import { Modal } from '@/components/ui';

export interface SemesterFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'create' | 'edit';
  initialSemester?: Semester;
  defaultAcademicYear: number;
  era: CalendarEra;
  shouldDefaultCurrent?: boolean;
  onSaved?: (semester: Semester) => void;
}

const TERM_PRESETS = ['1', '2', '3', 'ฤดูร้อน'] as const;

export function SemesterFormModal({
  isOpen,
  onClose,
  mode,
  initialSemester,
  defaultAcademicYear,
  era,
  shouldDefaultCurrent = false,
  onSaved,
}: SemesterFormModalProps) {
  const [name, setName] = useState('');
  const [academicYear, setAcademicYear] = useState(String(defaultAcademicYear));
  const [term, setTerm] = useState('1');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isCurrent, setIsCurrent] = useState(false);
  const [nameManuallyEdited, setNameManuallyEdited] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    setError(null);
    if (mode === 'edit' && initialSemester) {
      setName(initialSemester.name);
      setAcademicYear(String(initialSemester.academicYear));
      setTerm(initialSemester.term);
      setStartDate(initialSemester.startDate ?? '');
      setEndDate(initialSemester.endDate ?? '');
      setIsCurrent(initialSemester.isCurrent);
      setNameManuallyEdited(true);
    } else {
      const yearStr = String(defaultAcademicYear);
      setTerm('1');
      setAcademicYear(yearStr);
      setName(`1/${yearStr}`);
      setStartDate('');
      setEndDate('');
      setIsCurrent(shouldDefaultCurrent);
      setNameManuallyEdited(false);
    }
  }, [isOpen, mode, initialSemester, defaultAcademicYear, shouldDefaultCurrent]);

  const handleTermSelect = (nextTerm: string) => {
    setTerm(nextTerm);
    if (mode === 'create' && !nameManuallyEdited) {
      setName(`${nextTerm}/${academicYear}`);
    }
  };

  const handleYearChange = (nextYear: string) => {
    setAcademicYear(nextYear);
    if (mode === 'create' && !nameManuallyEdited) {
      setName(`${term}/${nextYear}`);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    const trimmedTerm = term.trim();
    const parsedYear = Number(academicYear);

    if (!trimmedName) {
      setError('กรุณาระบุชื่อภาคการศึกษา');
      return;
    }
    if (!Number.isInteger(parsedYear) || parsedYear <= 0) {
      setError('กรุณาระบุปีการศึกษาเป็นตัวเลขจำนวนเต็ม (เช่น 2569)');
      return;
    }
    if (!trimmedTerm) {
      setError('กรุณาระบุเทอม');
      return;
    }
    if (startDate && endDate && startDate > endDate) {
      setError('วันเริ่มต้นต้องไม่หลังวันสิ้นสุดภาคการศึกษา');
      return;
    }

    setIsSubmitting(true);
    try {
      let saved: Semester;
      if (mode === 'edit' && initialSemester) {
        saved = await updateSemester(initialSemester.id, {
          name: trimmedName,
          academicYear: parsedYear,
          term: trimmedTerm,
          startDate: startDate || null,
          endDate: endDate || null,
          isCurrent: initialSemester.isArchived ? false : isCurrent,
        });
      } else {
        saved = await createSemester({
          name: trimmedName,
          academicYear: parsedYear,
          term: trimmedTerm,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          isCurrent,
        });
      }
      onSaved?.(saved);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกภาคการศึกษาได้',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const isArchivedEdit = mode === 'edit' && Boolean(initialSemester?.isArchived);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={mode === 'edit' ? 'แก้ไขภาคการศึกษา' : 'เพิ่มภาคการศึกษาใหม่'}
      subtitle="ใช้ปีพุทธศักราช (พ.ศ.) และเก็บข้อมูลลงใน IndexedDB อัตโนมัติ"
      disableClose={isSubmitting}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div>
          <label
            htmlFor="semester-name"
            className="block text-xs font-medium text-ink-secondary sm:text-sm"
          >
            ชื่อภาคการศึกษา <span className="text-rose-600">*</span>
          </label>
          <input
            id="semester-name"
            type="text"
            required
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setNameManuallyEdited(true);
            }}
            placeholder="เช่น 1/2569 หรือ ภาคต้น 2569"
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="semester-year"
              className="block text-xs font-medium text-ink-secondary sm:text-sm"
            >
              ปีการศึกษา (พ.ศ.) <span className="text-rose-600">*</span>
            </label>
            <input
              id="semester-year"
              type="number"
              inputMode="numeric"
              min={2400}
              max={3000}
              required
              value={academicYear}
              onChange={(e) => handleYearChange(e.target.value)}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-ink-primary focus:border-accent"
            />
          </div>

          <div>
            <label
              htmlFor="semester-term"
              className="block text-xs font-medium text-ink-secondary sm:text-sm"
            >
              เทอม <span className="text-rose-600">*</span>
            </label>
            <input
              id="semester-term"
              type="text"
              required
              value={term}
              onChange={(e) => handleTermSelect(e.target.value)}
              placeholder="เช่น 1, 2, ฤดูร้อน"
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-ink-primary focus:border-accent"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {TERM_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => handleTermSelect(preset)}
              className={cn(
                'min-h-[34px] rounded-lg border px-3 text-xs font-medium transition-colors',
                term === preset
                  ? 'border-accent/30 bg-accent-soft text-accent'
                  : 'border-border-subtle bg-surface-subtle text-ink-secondary hover:bg-surface-muted',
              )}
            >
              เทอม {preset}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="semester-start-date"
              className="block text-xs font-medium text-ink-secondary sm:text-sm"
            >
              วันเปิดเทอม{' '}
              <span className="text-xs font-normal text-ink-muted">(ไม่บังคับ)</span>
            </label>
            <input
              id="semester-start-date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-ink-primary focus:border-accent"
            />
            {startDate ? (
              <p className="mt-1 text-xs text-accent">
                {formatThaiDate(startDate, { style: 'medium', era })}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="semester-end-date"
              className="block text-xs font-medium text-ink-secondary sm:text-sm"
            >
              วันปิดเทอม{' '}
              <span className="text-xs font-normal text-ink-muted">(ไม่บังคับ)</span>
            </label>
            <input
              id="semester-end-date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-ink-primary focus:border-accent"
            />
            {endDate ? (
              <p className="mt-1 text-xs text-accent">
                {formatThaiDate(endDate, { style: 'medium', era })}
              </p>
            ) : null}
          </div>
        </div>

        <label
          className={cn(
            'flex min-h-[44px] cursor-pointer items-start gap-3 rounded-xl border border-border-subtle bg-surface-subtle/55 px-3.5 py-3',
            isArchivedEdit && 'cursor-not-allowed opacity-60',
          )}
        >
          <input
            type="checkbox"
            checked={isCurrent}
            disabled={isArchivedEdit}
            onChange={(e) => setIsCurrent(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-border accent-[#47665D]"
          />
          <span className="text-xs leading-relaxed text-ink-secondary sm:text-sm">
            <span className="block font-medium text-ink-primary">
              ตั้งเป็นภาคการศึกษาปัจจุบัน
            </span>
            {isArchivedEdit
              ? 'ภาคการศึกษาในคลังเก็บไม่สามารถตั้งเป็นภาคเรียนปัจจุบันได้จนกว่าจะกู้คืน'
              : 'ระบบจะสลับภาคเรียนปัจจุบันเดิมออกโดยอัตโนมัติเพื่อให้มีภาคเรียนปัจจุบันเพียงหนึ่งเดียว'}
          </span>
        </label>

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
                : 'สร้างภาคการศึกษา'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
