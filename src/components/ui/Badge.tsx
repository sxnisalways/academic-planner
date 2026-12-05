import type { ReactNode } from 'react';
import type { PastelColorKey } from '@/types';
import { cn, PASTEL_PALETTE } from '@/utils';

export interface BadgeProps {
  children: ReactNode;
  tone?: 'neutral' | 'accent' | PastelColorKey;
  className?: string;
}

export function Badge({ children, tone = 'neutral', className }: BadgeProps) {
  if (tone === 'neutral') {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-subtle px-3 py-1 text-xs font-medium text-ink-secondary',
          className,
        )}
      >
        {children}
      </span>
    );
  }

  if (tone === 'accent') {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs font-medium text-accent',
          className,
        )}
      >
        {children}
      </span>
    );
  }

  const palette = PASTEL_PALETTE[tone];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium',
        className,
      )}
      style={{
        backgroundColor: palette.bg,
        color: palette.text,
      }}
    >
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: palette.dot }}
        aria-hidden="true"
      />
      {children}
    </span>
  );
}
