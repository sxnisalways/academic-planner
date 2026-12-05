import type { ReactNode } from 'react';
import { Database, Layers } from 'lucide-react';
import { Badge } from './Badge';
import { SurfaceCard } from './SurfaceCard';

export interface StoreMetric {
  label: string;
  count: number;
  unit: string;
  storeName: string;
}

export interface ModuleFoundationCardProps {
  icon: ReactNode;
  title: string;
  summary: string;
  metrics: StoreMetric[];
  plannedCapabilities: string[];
  extraContent?: ReactNode;
}

export function ModuleFoundationCard({
  icon,
  title,
  summary,
  metrics,
  plannedCapabilities,
  extraContent,
}: ModuleFoundationCardProps) {
  return (
    <div className="space-y-5">
      <SurfaceCard padding="lg">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent">
              {icon}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-ink-primary sm:text-lg">
                  {title}
                </h2>
                <Badge tone="accent">โครงสร้างฐานข้อมูลพร้อมใช้งาน</Badge>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                {summary}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {metrics.map((metric) => (
            <div
              key={metric.storeName}
              className="rounded-xl border border-border-subtle bg-surface-subtle/60 px-4 py-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-ink-secondary">
                  {metric.label}
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-muted">
                  <Database className="h-3 w-3" aria-hidden="true" />
                  {metric.storeName}
                </span>
              </div>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight text-ink-primary">
                {metric.count}{' '}
                <span className="text-sm font-normal text-ink-secondary">
                  {metric.unit}
                </span>
              </p>
            </div>
          ))}
        </div>

        {extraContent ? <div className="mt-6">{extraContent}</div> : null}
      </SurfaceCard>

      <SurfaceCard padding="md" className="bg-surface-subtle/40">
        <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-ink-secondary">
          <Layers className="h-4 w-4 text-accent" aria-hidden="true" />
          <span>ขอบเขตที่เตรียมไว้สำหรับเฟสถัดไป</span>
        </div>
        <ul className="mt-3 space-y-2">
          {plannedCapabilities.map((item) => (
            <li
              key={item}
              className="flex items-start gap-2.5 text-sm text-ink-secondary"
            >
              <span
                className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent/70"
                aria-hidden="true"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </SurfaceCard>
    </div>
  );
}
