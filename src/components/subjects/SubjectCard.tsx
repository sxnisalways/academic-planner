import { Pencil, Trash2, User } from 'lucide-react';
import type { Subject } from '@/types';
import { PASTEL_PALETTE } from '@/utils';
import { SurfaceCard } from '@/components/ui';

export interface SubjectCardProps {
  subject: Subject;
  onEdit: (subject: Subject) => void;
  onDelete: (subject: Subject) => void;
}

export function SubjectCard({ subject, onEdit, onDelete }: SubjectCardProps) {
  const palette = PASTEL_PALETTE[subject.color] ?? PASTEL_PALETTE.sage;

  return (
    <SurfaceCard
      padding="none"
      className="flex h-full flex-col overflow-hidden transition-shadow hover:shadow-md"
    >
      <div
        className="h-1.5 w-full shrink-0"
        style={{ backgroundColor: palette.dot }}
        aria-hidden="true"
      />

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <span
            className="inline-flex max-w-[70%] items-center gap-1.5 truncate rounded-full px-2.5 py-1 text-xs font-medium"
            style={{ backgroundColor: palette.bg, color: palette.text }}
          >
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: palette.dot }}
              aria-hidden="true"
            />
            <span className="truncate">
              {subject.code ? subject.code : palette.labelTh}
            </span>
          </span>

          <div className="-mt-1.5 -mr-1.5 flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => onEdit(subject)}
              aria-label={`แก้ไขรายวิชา ${subject.name}`}
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink-primary"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(subject)}
              aria-label={`ลบรายวิชา ${subject.name}`}
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-ink-muted transition-colors hover:bg-rose-50 hover:text-rose-700"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <h3 className="mt-2.5 text-base font-semibold leading-snug text-ink-primary">
          {subject.name}
        </h3>

        {subject.instructor ? (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-secondary">
            <User className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
            <span className="truncate">{subject.instructor}</span>
          </p>
        ) : null}

        {subject.notes ? (
          <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-ink-muted">
            {subject.notes}
          </p>
        ) : null}
      </div>
    </SurfaceCard>
  );
}
