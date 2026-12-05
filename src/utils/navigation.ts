import type { NavItem } from '@/types';

export const NAV_ITEMS: readonly NavItem[] = [
  {
    id: 'planner',
    path: '/',
    label: 'แพลนเนอร์',
    shortLabel: 'แพลนเนอร์',
    description: 'ภาพรวมรายสัปดาห์ งานวันนี้ และกำหนดส่งที่ใกล้ถึง',
    showInMobileTabs: true,
  },
  {
    id: 'calendar',
    path: '/calendar',
    label: 'ปฏิทิน',
    shortLabel: 'ปฏิทิน',
    description: 'ตารางกำหนดส่งและแผนรายวันแบบ พ.ศ. เริ่มต้นวันจันทร์',
    showInMobileTabs: true,
  },
  {
    id: 'subjects',
    path: '/subjects',
    label: 'รายวิชา',
    shortLabel: 'รายวิชา',
    description: 'จัดการวิชาเรียน รหัสวิชา และโทนสีแยกหมวดหมู่',
    showInMobileTabs: true,
  },
  {
    id: 'projects',
    path: '/projects',
    label: 'โปรเจกต์',
    shortLabel: 'โปรเจกต์',
    description: 'ติดตามโปรเจกต์ระยะยาวและไมล์สโตนสำคัญ',
    showInMobileTabs: true,
  },
  {
    id: 'tasks',
    path: '/tasks',
    label: 'งานทั้งหมด',
    shortLabel: 'งาน',
    description: 'รวมการบ้าน ชิ้นงาน และงานย่อยทั้งหมดในที่เดียว',
    showInMobileTabs: true,
  },
  {
    id: 'settings',
    path: '/settings',
    label: 'ตั้งค่าและสำรองข้อมูล',
    shortLabel: 'ตั้งค่า',
    description: 'ข้อมูลระบบ Local-First ปฏิทิน พ.ศ. และการสำรองข้อมูล',
    showInMobileTabs: false,
  },
] as const;

export function getNavItemByPath(pathname: string): NavItem {
  if (pathname === '/') {
    return NAV_ITEMS[0];
  }
  const matched = NAV_ITEMS.find(
    (item) => item.path !== '/' && pathname.startsWith(item.path),
  );
  return matched ?? NAV_ITEMS[0];
}
