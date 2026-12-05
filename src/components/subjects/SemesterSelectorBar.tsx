import {
  Archive,
  ArchiveRestore,
  CalendarRange,
  CheckCircle2,
  Pencil,
  Plus,
} from 'lucide-react';
import type { CalendarEra, Semester } from '@/types';
import { cn, formatSemesterDateRange } from '@/utils';
import { Badge, SurfaceCard } from '@/components/ui';

export type SemesterFilterValue = 'all' | 'archived' | string;

export interface SemesterSelectorBarProps {
  activeSemesters: Semester[];
  archivedSemesters: Semester[];
  selectedFilter: SemesterFilterValue;
  onSelectFilter: (value: SemesterFilterValue) => void;
  subjectCountsBySemester: Map<string, number>;
  era: CalendarEra;
  onCreateSemester: () => void;
  onEditSemester: (semester: Semester) => void;
  onSetCurrentSemester: (semester: Semester) => void;
  onArchiveSemester: (semester: Semester) => void;
  onRestoreSemester: (semester: Semester) => void;
}

export function SemesterSelectorBar({
  activeSemesters,
  archivedSemesters,
  selectedFilter,
  onSelectFilter,
  subjectCountsBySemester,
  era,
  onCreateSemester,
  onEditSemester,
  onSetCurrentSemester,
  onArchiveSemester,
  onRestoreSemester,
}: SemesterSelectorBarProps) {
  const allSemesters = [...activeSemesters, ...archivedSemesters];
  const selectedSemester =
    selectedFilter !== 'all' && selectedFilter !== 'archived'
      ? allSemesters.find((s) => s.id === selectedFilter)
      : undefined;

  const selectedDateRange = selectedSemester
    ? formatSemesterDateRange(
        selectedSemester.startDate,
        selectedSemester.endDate,
        era,
      )
    : null;

  return (
    <SurfaceCard padding="md">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-ink-primary sm:text-base">
            ภาคการศึกษา
          </h2>
          <p className="text-xs text-ink-muted">
            เลือกดูตามภาคเรียน ปรับภาคเรียนปัจจุบัน หรือจัดการคลังเก็บ
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateSemester}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-surface-subtle px-3.5 text-xs font-medium text-ink-primary transition-colors hover:bg-surface-muted sm:text-sm"
        >
          <Plus className="h-4 w-4 text-accent" aria-hidden="true" />
          <span>เพิ่มภาคเรียน</span>
        </button>
      </div>

      {/* Semester filter pills */}
      <div
        role="tablist"
        aria-label="ตัวกรองภาคการศึกษา"
        className="mt-4 flex flex-wrap gap-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={selectedFilter === 'all'}
          onClick={() => onSelectFilter('all')}
          className={cn(
            'inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-medium transition-colors sm:text-sm',
            selectedFilter === 'all'
              ? 'border-accent/30 bg-accent-soft text-accent'
              : 'border-border-subtle bg-surface-subtle/60 text-ink-secondary hover:bg-surface-muted/70 hover:text-ink-primary',
          )}
        >
          <span>ทุกภาคเรียนที่ใช้งาน</span>
          <span className="rounded-full bg-surface/80 px-2 py-0.5 text-[11px] tabular-nums text-ink-muted">
            {activeSemesters.length}
          </span>
        </button>

        {activeSemesters.map((semester) => {
          const isSelected = selectedFilter === semester.id;
          const count = subjectCountsBySemester.get(semester.id) ?? 0;

          return (
            <button
              key={semester.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onSelectFilter(semester.id)}
              className={cn(
                'inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3.5 text-xs font-medium transition-colors sm:text-sm',
                isSelected
                  ? 'border-accent/30 bg-accent-soft text-accent'
                  : 'border-border-subtle bg-surface-subtle/60 text-ink-secondary hover:bg-surface-muted/70 hover:text-ink-primary',
              )}
            >
              {semester.isCurrent ? (
                <span
                  className="h-2 w-2 rounded-full bg-accent"
                  title="ภาคเรียนปัจจุบัน"
                  aria-label="ภาคเรียนปัจจุบัน"
                />
              ) : null}
              <span>{semester.name}</span>
              <span className="rounded-full bg-surface/80 px-2 py-0.5 text-[11px] tabular-nums text-ink-muted">
                {count}
              </span>
            </button>
          );
        })}

        {archivedSemesters.length > 0 || selectedFilter === 'archived' ? (
          <button
            type="button"
            role="tab"
            aria-selected={selectedFilter === 'archived'}
            onClick={() => onSelectFilter('archived')}
            className={cn(
              'inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-medium transition-colors sm:text-sm',
              selectedFilter === 'archived'
                ? 'border-accent/30 bg-accent-soft text-accent'
                : 'border-border-subtle bg-surface-subtle/60 text-ink-secondary hover:bg-surface-muted/70 hover:text-ink-primary',
            )}
          >
            <Archive className="h-3.5 w-3.5" aria-hidden="true" />
            <span>คลังเก็บ</span>
            <span className="rounded-full bg-surface/80 px-2 py-0.5 text-[11px] tabular-nums text-ink-muted">
              {archivedSemesters.length}
            </span>
          </button>
        ) : null}
      </div>

      {/* Selected semester details & actions */}
      {selectedSemester ? (
        <div className="mt-4 flex flex-col gap-3 rounded-xl border border-border-subtle bg-surface-subtle/55 p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-ink-primary">
                {selectedSemester.name}
              </span>
              {selectedSemester.isCurrent ? (
                <Badge tone="accent">ภาคเรียนปัจจุบัน</Badge>
              ) : null}
              {selectedSemester.isArchived ? (
                <Badge tone="stone">เก็บเข้าคลังแล้ว</Badge>
              ) : null}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-secondary">
              <span>
                ปีการศึกษา {selectedSemester.academicYear} · เทอม{' '}
                {selectedSemester.term}
              </span>
              {selectedDateRange ? (
                <span className="inline-flex items-center gap-1 text-ink-muted">
                  <CalendarRange className="h-3.5 w-3.5" aria-hidden="true" />
                  {selectedDateRange}
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!selectedSemester.isArchived && !selectedSemester.isCurrent ? (
              <button
                type="button"
                onClick={() => onSetCurrentSemester(selectedSemester)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-accent/25 bg-accent-soft px-3 text-xs font-medium text-accent transition-colors hover:bg-accent/15"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>ตั้งเป็นภาคเรียนปัจจุบัน</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => onEditSemester(selectedSemester)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink-primary"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>แก้ไข</span>
            </button>

            {selectedSemester.isArchived ? (
              <button
                type="button"
                onClick={() => onRestoreSemester(selectedSemester)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-accent/25 bg-accent-soft px-3 text-xs font-medium text-accent transition-colors hover:bg-accent/15"
              >
                <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                <span>กู้คืนภาคเรียน</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onArchiveSemester(selectedSemester)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink-primary"
              >
                <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                <span>เก็บเข้าคลัง</span>
              </button>
            )}
          </div>
        </div>
      ) : null}
    </SurfaceCard>
  );
}
