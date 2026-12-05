import { Badge } from '@/components/ui';
import { PageHeader } from '@/components/layout';
import {
  TodayTasksCard,
  UpcomingDeadlinesCard,
  WeeklyOverviewCard,
} from '@/components/planner';
import type { DatabaseOverviewData } from '@/hooks';
import type { CalendarEra } from '@/types';
import {
  formatThaiDate,
  getThaiGreeting,
  type BangkokNowParts,
  type WeekRangeInfo,
} from '@/utils';

export interface PlannerPageProps {
  now: BangkokNowParts;
  week: WeekRangeInfo;
  era: CalendarEra;
  overview: DatabaseOverviewData;
}

export function PlannerPage({ now, week, era, overview }: PlannerPageProps) {
  const greeting = getThaiGreeting(now.hour);
  const fullThaiDate = formatThaiDate(now.isoDate, { style: 'full', era });

  return (
    <div>
      <PageHeader
        title={greeting}
        subtitle={`${fullThaiDate} · เขตเวลา Asia/Bangkok`}
        trailing={<Badge tone="accent">สัปดาห์เริ่มต้นวันจันทร์</Badge>}
      />

      <div className="space-y-6">
        <WeeklyOverviewCard
          week={week}
          weekTasks={overview.weekTasks}
          era={era}
        />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <TodayTasksCard
              todayIso={now.isoDate}
              tasks={overview.todayTasks}
              era={era}
            />
          </div>
          <div className="lg:col-span-5">
            <UpcomingDeadlinesCard
              tasks={overview.upcomingDeadlines.tasks}
              milestones={overview.upcomingDeadlines.milestones}
              era={era}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
