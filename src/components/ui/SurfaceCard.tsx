import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/utils';

export interface SurfaceCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const PADDING_CLASSES: Record<NonNullable<SurfaceCardProps['padding']>, string> = {
  none: '',
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-7',
};

export function SurfaceCard({
  children,
  padding = 'md',
  className,
  ...props
}: SurfaceCardProps) {
  return (
    <section
      className={cn(
        'rounded-2xl border border-border-subtle bg-surface shadow-[var(--shadow-card)]',
        PADDING_CLASSES[padding],
        className,
      )}
      {...props}
    >
      {children}
    </section>
  );
}
