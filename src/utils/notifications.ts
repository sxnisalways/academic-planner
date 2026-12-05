import type { ISODateString, Task } from '@/types';
import { addDays, formatThaiDate } from './date';

export type LocalNotificationPermission = NotificationPermission | 'unsupported';

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): LocalNotificationPermission {
  if (!isNotificationSupported()) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<LocalNotificationPermission> {
  if (!isNotificationSupported()) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function getUpcomingDeadlineTasks(
  tasks: Task[],
  todayIso: ISODateString,
  leadDays: number = 1,
): Task[] {
  const limitIso = addDays(todayIso, Math.max(0, leadDays));
  return tasks
    .filter(
      (task) =>
        task.status !== 'done' &&
        Boolean(task.dueDate) &&
        task.dueDate! <= limitIso,
    )
    .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''));
}

export function notifyUpcomingDeadlinesIfAllowed(params: {
  tasks: Task[];
  todayIso: ISODateString;
  leadDays?: number;
  forceTest?: boolean;
}): { sent: boolean; count: number; reason?: string } {
  const { tasks, todayIso, leadDays = 1, forceTest = false } = params;

  if (!isNotificationSupported()) {
    return { sent: false, count: 0, reason: 'เบราว์เซอร์ไม่รองรับการแจ้งเตือน' };
  }

  if (Notification.permission !== 'granted') {
    return { sent: false, count: 0, reason: 'ยังไม่ได้รับอนุญาตให้แจ้งเตือน' };
  }

  const dueSoon = getUpcomingDeadlineTasks(tasks, todayIso, leadDays);

  if (dueSoon.length === 0 && !forceTest) {
    return { sent: false, count: 0 };
  }

  try {
    if (dueSoon.length === 0 && forceTest) {
      new Notification('Academic Planner — ทดสอบการแจ้งเตือน', {
        body: `ระบบแจ้งเตือนในเครื่องพร้อมใช้งาน (${formatThaiDate(todayIso, { style: 'short', era: 'BE' })})`,
      });
      return { sent: true, count: 0 };
    }

    const first = dueSoon[0];
    const extraCount = dueSoon.length - 1;
    const dueLabel = first.dueDate
      ? formatThaiDate(first.dueDate, { style: 'short', era: 'BE' })
      : '';
    const body =
      extraCount > 0
        ? `${first.title} (ส่ง ${dueLabel}) และอีก ${extraCount} งานที่ใกล้ถึง/เลยกำหนด`
        : `${first.title} (กำหนดส่ง ${dueLabel})`;

    new Notification(`Academic Planner — แจ้งเตือนกำหนดส่ง (${dueSoon.length} งาน)`, {
      body,
    });
    return { sent: true, count: dueSoon.length };
  } catch {
    return { sent: false, count: dueSoon.length, reason: 'ไม่สามารถสร้างการแจ้งเตือนได้' };
  }
}
