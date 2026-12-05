import { BookOpen } from 'lucide-react';
import { PageHeader } from '@/components/layout';
import { ModuleFoundationCard } from '@/components/ui';
import type { DatabaseStoreCounts } from '@/types';
import { PASTEL_PALETTE_LIST } from '@/utils';

export interface SubjectsPageProps {
  counts: DatabaseStoreCounts;
}

export function SubjectsPage({ counts }: SubjectsPageProps) {
  return (
    <div>
      <PageHeader
        title="รายวิชา"
        subtitle="จัดระเบียบวิชาเรียน รหัสวิชา ภาคการศึกษา และโทนสีพาสเทล"
      />

      <ModuleFoundationCard
        icon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
        title="ฐานข้อมูลรายวิชาและชุดสีพาสเทล"
        summary="ตาราง subjects ใน IndexedDB พร้อมจัดเก็บข้อมูลรายวิชา รหัสวิชา ชื่ออาจารย์ผู้สอน หน่วยกิต และภาคการศึกษาแบบอัตโนมัติในเครื่อง"
        metrics={[
          {
            label: 'รายวิชาที่บันทึกไว้',
            count: counts.subjects,
            unit: 'รายวิชา',
            storeName: 'subjects',
          },
          {
            label: 'งานที่เชื่อมโยงได้',
            count: counts.tasks,
            unit: 'งาน',
            storeName: 'tasks',
          },
          {
            label: 'โปรเจกต์ที่เชื่อมโยงได้',
            count: counts.projects,
            unit: 'โปรเจกต์',
            storeName: 'projects',
          },
        ]}
        extraContent={
          <div>
            <p className="text-xs font-medium text-ink-secondary">
              ชุดโทนสีพาสเทลที่เตรียมไว้สำหรับแยกรายวิชา
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {PASTEL_PALETTE_LIST.map((token) => (
                <span
                  key={token.key}
                  className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium"
                  style={{ backgroundColor: token.bg, color: token.text }}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: token.dot }}
                    aria-hidden="true"
                  />
                  {token.labelTh}
                </span>
              ))}
            </div>
          </div>
        }
        plannedCapabilities={[
          'เพิ่ม แก้ไข และจัดเก็บรายวิชาตามภาคการศึกษา (Archive)',
          'เลือกโทนสีพาสเทลประจำรายวิชาเพื่อให้แยกแยะในแพลนเนอร์และปฏิทินได้ทันที',
          'ดูสรุปจำนวนงานค้างและโปรเจกต์แยกตามแต่ละรายวิชา',
        ]}
      />
    </div>
  );
}
