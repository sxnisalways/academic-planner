import { FolderKanban } from 'lucide-react';
import { PageHeader } from '@/components/layout';
import { ModuleFoundationCard } from '@/components/ui';
import type { DatabaseStoreCounts } from '@/types';

export interface ProjectsPageProps {
  counts: DatabaseStoreCounts;
}

export function ProjectsPage({ counts }: ProjectsPageProps) {
  return (
    <div>
      <PageHeader
        title="โปรเจกต์"
        subtitle="วางแผนโปรเจกต์ระยะยาวและแบ่งระยะงานออกเป็นไมล์สโตน"
      />

      <ModuleFoundationCard
        icon={<FolderKanban className="h-5 w-5" aria-hidden="true" />}
        title="โครงสร้างโปรเจกต์และไมล์สโตนพร้อมใช้งาน"
        summary="ตาราง projects และ milestones ใน IndexedDB ถูกออกแบบให้เชื่อมโยงกันด้วย projectId และดัชนีลำดับขั้น เพื่อรองรับการติดตามโปรเจกต์ระยะยาวอย่างเป็นระบบ"
        metrics={[
          {
            label: 'โปรเจกต์ที่บันทึกไว้',
            count: counts.projects,
            unit: 'โปรเจกต์',
            storeName: 'projects',
          },
          {
            label: 'ไมล์สโตนทั้งหมด',
            count: counts.milestones,
            unit: 'รายการ',
            storeName: 'milestones',
          },
          {
            label: 'งานในโปรเจกต์',
            count: counts.tasks,
            unit: 'งาน',
            storeName: 'tasks',
          },
        ]}
        plannedCapabilities={[
          'สร้างโปรเจกต์ระยะยาวพร้อมกำหนดระยะเวลาเริ่มต้น–วันส่ง และผูกกับรายวิชา',
          'แบ่งเป้าหมายย่อยเป็นไมล์สโตนพร้อมคำนวณความคืบหน้าอัตโนมัติ',
          'เชื่อมโยงงานและงานย่อยเข้ากับไมล์สโตนที่เกี่ยวข้อง',
        ]}
      />
    </div>
  );
}
