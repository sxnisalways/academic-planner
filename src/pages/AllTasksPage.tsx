import { ListTodo } from 'lucide-react';
import { PageHeader } from '@/components/layout';
import { ModuleFoundationCard } from '@/components/ui';
import type { DatabaseStoreCounts } from '@/types';

export interface AllTasksPageProps {
  counts: DatabaseStoreCounts;
}

export function AllTasksPage({ counts }: AllTasksPageProps) {
  return (
    <div>
      <PageHeader
        title="งานทั้งหมด"
        subtitle="รวบรวมการบ้าน ชิ้นงาน การเตรียมสอบ และงานย่อยในที่เดียว"
      />

      <ModuleFoundationCard
        icon={<ListTodo className="h-5 w-5" aria-hidden="true" />}
        title="ฐานข้อมูลงานและงานย่อยพร้อมใช้งาน"
        summary="ตาราง tasks และ subtasks ใน IndexedDB มีดัชนีสำหรับค้นหาและจัดเรียงตามสถานะ วันครบกำหนด รายวิชา โปรเจกต์ และลำดับงานย่อยเรียบร้อยแล้ว"
        metrics={[
          {
            label: 'งานทั้งหมด',
            count: counts.tasks,
            unit: 'งาน',
            storeName: 'tasks',
          },
          {
            label: 'งานย่อยทั้งหมด',
            count: counts.subtasks,
            unit: 'รายการ',
            storeName: 'subtasks',
          },
        ]}
        plannedCapabilities={[
          'สร้างและแก้ไขงาน การบ้าน การอ่านหนังสือ และวันสอบอย่างรวดเร็ว',
          'แตกงานใหญ่เป็นรายการงานย่อย (Subtasks) และบันทึกความคืบหน้าอัตโนมัติ',
          'กรองและเรียงลำดับตามรายวิชา สถานะ ความสำคัญ และกำหนดส่ง',
        ]}
      />
    </div>
  );
}
