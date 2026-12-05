import type { ISODateString, Task } from '@/types';
import { addDays, formatThaiDate } from './date';
import { isTaskOverdue } from './tasks';

export type SmartInsightKind =
  | 'overdue'
  | 'approaching_deadline'
  | 'high_priority'
  | 'unscheduled'
  | 'scheduling_conflict';

export interface SmartPlanningInsight {
  id: string;
  kind: SmartInsightKind;
  severity: 'urgent' | 'warning' | 'info';
  title: string;
  description: string;
  tasks: Task[];
}

export function generateSmartPlanningInsights(params: {
  tasks: Task[];
  todayIso: ISODateString;
}): SmartPlanningInsight[] {
  const { tasks, todayIso } = params;
  const activeTasks = tasks.filter((t) => t.status !== 'done');
  const insights: SmartPlanningInsight[] = [];

  // 1. Overdue tasks
  const overdue = activeTasks.filter((t) => isTaskOverdue(t, todayIso));
  if (overdue.length > 0) {
    insights.push({
      id: 'insight-overdue',
      kind: 'overdue',
      severity: 'urgent',
      title: `มีงานเลยกำหนดส่ง ${overdue.length} งาน`,
      description: 'ควรเร่งจัดการงานที่เลยกำหนดหรือปรับแผนวันที่จะทำให้เป็นปัจจุบัน',
      tasks: overdue,
    });
  }

  // 2. Approaching deadlines (today .. +3 days)
  const soonLimit = addDays(todayIso, 3);
  const approaching = activeTasks.filter(
    (t) => Boolean(t.dueDate) && t.dueDate! >= todayIso && t.dueDate! <= soonLimit,
  );
  if (approaching.length > 0) {
    insights.push({
      id: 'insight-approaching',
      kind: 'approaching_deadline',
      severity: 'warning',
      title: `กำหนดส่งใกล้ถึงใน 3 วัน (${approaching.length} งาน)`,
      description: 'งานเหล่านี้ใกล้ครบกำหนดส่งในเร็วๆ นี้ แนะนำให้ตรวจสอบความคืบหน้า',
      tasks: approaching,
    });
  }

  // 3. High priority active tasks
  const highPriority = activeTasks.filter((t) => t.priority === 'high');
  if (highPriority.length > 0) {
    insights.push({
      id: 'insight-high-priority',
      kind: 'high_priority',
      severity: 'warning',
      title: `งานความสำคัญสูงที่ยังไม่เสร็จ ${highPriority.length} งาน`,
      description: 'ควรจัดลำดับความสำคัญให้กับงานกลุ่มนี้เป็นอันดับแรก',
      tasks: highPriority,
    });
  }

  // 4. Unscheduled active tasks (prioritize those that already have a dueDate)
  const unscheduled = activeTasks
    .filter((t) => !t.scheduledDate)
    .sort((a, b) => {
      if (Boolean(a.dueDate) !== Boolean(b.dueDate)) {
        return a.dueDate ? -1 : 1;
      }
      return (a.dueDate ?? '9999-12-31').localeCompare(
        b.dueDate ?? '9999-12-31',
      );
    });
  if (unscheduled.length > 0) {
    insights.push({
      id: 'insight-unscheduled',
      kind: 'unscheduled',
      severity: 'info',
      title: `มีงานที่ยังไม่ได้กำหนดวันลงมือทำ ${unscheduled.length} งาน`,
      description: 'การระบุวันที่จะทำ (Scheduled Date) ช่วยลดงานค้างก่อนถึงวันส่งจริง',
      tasks: unscheduled,
    });
  }

  // 5. Rule-based scheduling conflict detection
  const conflictTasks: Task[] = [];
  const conflictReasons: string[] = [];

  const afterDue = activeTasks.filter(
    (t) =>
      Boolean(t.scheduledDate) &&
      Boolean(t.dueDate) &&
      t.scheduledDate! > t.dueDate!,
  );
  if (afterDue.length > 0) {
    conflictTasks.push(...afterDue);
    conflictReasons.push(
      `มี ${afterDue.length} งานที่วางแผนทำหลังวันครบกำหนดส่ง`,
    );
  }

  const byScheduledDate = new Map<ISODateString, Task[]>();
  for (const task of activeTasks) {
    if (!task.scheduledDate) {
      continue;
    }
    const list = byScheduledDate.get(task.scheduledDate) ?? [];
    list.push(task);
    byScheduledDate.set(task.scheduledDate, list);
  }

  for (const [dateIso, dayTasks] of byScheduledDate.entries()) {
    const totalMinutes = dayTasks.reduce(
      (sum, item) => sum + (item.estimatedMinutes ?? 0),
      0,
    );
    if (dayTasks.length >= 3 || totalMinutes >= 240) {
      for (const t of dayTasks) {
        if (!conflictTasks.some((existing) => existing.id === t.id)) {
          conflictTasks.push(t);
        }
      }
      const timeNote =
        totalMinutes >= 240 ? ` (รวม ~${Math.round(totalMinutes / 60)} ชม.)` : '';
      conflictReasons.push(
        `${formatThaiDate(dateIso, { style: 'short', era: 'BE' })} มีงานกระจุกตัว ${dayTasks.length} งาน${timeNote}`,
      );
    }
  }

  if (conflictReasons.length > 0) {
    insights.push({
      id: 'insight-conflicts',
      kind: 'scheduling_conflict',
      severity: 'warning',
      title: 'พบตารางงานที่อาจชนกันหรือหนาแน่นเกินไป',
      description: conflictReasons.join(' · '),
      tasks: conflictTasks,
    });
  }

  return insights;
}
