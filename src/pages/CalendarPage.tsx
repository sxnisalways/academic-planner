import { CalendarDays } from 'lucide-react';
import { PageHeader } from '@/components/layout';
import { Badge, ModuleFoundationCard } from '@/components/ui';
import type { DatabaseStoreCounts } from '@/types';
import type { CalendarEra } from '@/types';
import { formatThaiMonthYear, type BangkokNowParts } from '@/utils';

export interface CalendarPageProps {
  now: BangkokNowParts;
  era: CalendarEra;
  counts: DatabaseStoreCounts;
}

export function CalendarPage({ now, era, counts }: CalendarPageProps) {
  const monthYearLabel = formatThaiMonthYear(now.year, now.month, era);

  return (
    <div>
      <PageHeader
        title="ปฏิทิน"
        subtitle={`${monthYearLabel} · วันจันทร์เป็นวันแรกของสัปดาห์`}
        trailing={<Badge tone="neutral">พ.ศ. · Asia/Bangkok</Badge>}
      />

      <ModuleFoundationCard
        icon={<CalendarDays className="h-5 w-5" aria-hidden="true" />}
        title="โครงสร้างปฏิทินพุทธศักราชพร้อมใช้งาน"
        summary="ระบบคำนวณวันที่แบบพุทธศักราช (พ.ศ.) เขตเวลา Asia/Bangkok และการแบ่งสัปดาห์เริ่มต้นวันจันทร์ถูกติดตั้งและเชื่อมโยงกับดัชนีวันที่ใน IndexedDB เรียบร้อยแล้ว"
        metrics={[
          {
            label: 'งานที่รอแสดงบนปฏิทิน',
            count: counts.tasks,
            unit: 'งาน',
            storeName: 'tasks',
          },
          {
            label: 'ไมล์สโตนโปรเจกต์',
            count: counts.milestones,
            unit: 'รายการ',
            storeName: 'milestones',
          },
        ]}
        plannedCapabilities={[
          'มุมมองปฏิทินรายเดือนและรายสัปดาห์ที่แสดงวันครบกำหนดและตารางอ่านหนังสือ',
          'การสลับดูรายละเอียดงานและไมล์สโตนรายวันด้วยการแตะเพียงครั้งเดียว',
          'ตัวกรองแสดงผลแยกตามรายวิชาและประเภทของงาน',
        ]}
      />
    </div>
  );
}
