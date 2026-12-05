import {
  Archive,
  ArchiveRestore,
  BookOpen,
  CalendarRange,
  CheckCircle2,
  Pencil,
  Plus,
} from 'lucide-react';
import type { CalendarEra, Semester, Subject } from '@/types';
import { formatSemesterDateRange } from '@/utils';
import { Badge } from '@/components/ui';
import { SubjectCard } from './SubjectCard';

export interface SemesterGroupSectionProps {
  semester: Semester | null;
  subjects: Subject[];
  era: CalendarEra;
  isSearchActive: boolean;
  showSemesterActions?: boolean;
  onAddSubject: (semesterId?: string) => void;
  onEditSubject: (subject: Subject) => void;
  onDeleteSubject: (subject: Subject) => void;
  onSetCurrentSemester: (semester: Semester) => void;
  onEditSemester: (semester: Semester) => void;
  onArchiveSemester: (semester: Semester) => void;
  onRestoreSemester: (semester: Semester) => void;
}

export function SemesterGroupSection({
  semester,
  subjects,
  era,
  isSearchActive,
  showSemesterActions = true,
  onAddSubject,
  onEditSubject,
  onDeleteSubject,
  onSetCurrentSemester,
  onEditSemester,
  onArchiveSemester,
  onRestoreSemester,
}: SemesterGroupSectionProps) {
  const dateRangeLabel = semester
    ? formatSemesterDateRange(semester.startDate, semester.endDate, era)
    : null;

  return (
    <section className="space-y-3.5" aria-label={semester?.name ?? 'ยังไม่ระบุภาคเรียน'}>
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-ink-primary sm:text-lg">
              {semester ? semester.name : 'ยังไม่ระบุภาคเรียน'}
            </h3>
            {semester?.isCurrent ? (
              <Badge tone="accent">ภาคเรียนปัจจุบัน</Badge>
            ) : null}
            {semester?.isArchived ? (
              <Badge tone="stone">เก็บเข้าคลังแล้ว</Badge>
            ) : null}
            <Badge tone="neutral">{subjects.length} วิชา</Badge>
          </div>

          {semester ? (
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
              <span>
                ปีการศึกษา {semester.academicYear} · เทอม {semester.term}
              </span>
              {dateRangeLabel ? (
                <span className="inline-flex items-center gap-1">
                  <CalendarRange className="h-3.5 w-3.5" aria-hidden="true" />
                  {dateRangeLabel}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>

        {semester && showSemesterActions ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {!semester.isArchived && !semester.isCurrent ? (
              <button
                type="button"
                onClick={() => onSetCurrentSemester(semester)}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-accent/25 bg-accent-soft/75 px-3 text-xs font-medium text-accent transition-colors hover:bg-accent-soft"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>ตั้งเป็นปัจจุบัน</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => onEditSemester(semester)}
              aria-label={`แก้ไขภาคเรียน ${semester.name}`}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-border-subtle bg-surface px-3 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink-primary"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>แก้ไข</span>
            </button>

            {semester.isArchived ? (
              <button
                type="button"
                onClick={() => onRestoreSemester(semester)}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-accent/25 bg-accent-soft px-3 text-xs font-medium text-accent transition-colors hover:bg-accent/15"
              >
                <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                <span>กู้คืน</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onArchiveSemester(semester)}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-border-subtle bg-surface px-3 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink-primary"
              >
                <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                <span>เก็บเข้าคลัง</span>
              </button>
            )}
          </div>
        ) : null}
      </div>

      {subjects.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {subjects.map((subject) => (
            <SubjectCard
              key={subject.id}
              subject={subject}
              onEdit={onEditSubject}
              onDelete={onDeleteSubject}
            />
          ))}
        </div>
      ) : !isSearchActive && semester ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface-subtle/40 px-5 py-7 text-center">
          <BookOpen
            className="h-5 w-5 text-ink-muted"
            aria-hidden="true"
          />
          <p className="mt-2 text-sm font-medium text-ink-secondary">
            {semester.isArchived
              ? 'ไม่มีรายวิชาในภาคเรียนที่เก็บเข้าคลังนี้'
              : `ยังไม่มีรายวิชาในภาคเรียน ${semester.name}`}
          </p>
          {!semester.isArchived ? (
            <button
              type="button"
              onClick={() => onAddSubject(semester.id)}
              className="mt-3 inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-medium text-white transition-colors hover:bg-accent-hover sm:text-sm"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>เพิ่มรายวิชาในภาคเรียนนี้</span>
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
