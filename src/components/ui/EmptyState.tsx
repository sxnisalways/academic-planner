import type { ReactNode } from 'react';
import { cn } from '@/utils';

export interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description?: string;
  footer?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  footer,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface-subtle/45 px-5 py-7 text-center sm:px-6 sm:py-8',
        className,
      )}
    >
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-surface text-accent shadow-xs ring-1 ring-border-subtle">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-ink-primary sm:text-base">
        {title}
      </h3>
      {description ? (
        <p className="mt-1.5 max-w-md text-xs leading-relaxed text-ink-secondary sm:text-sm">
          {description}
        </p>
      ) : null}
      {footer ? <div className="mt-4">{footer}</div> : null}
    </div>
  );
}
