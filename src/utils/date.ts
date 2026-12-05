import type { CalendarEra, ISODateString, WeekdayNumber } from '@/types';

export const DEFAULT_TIMEZONE = 'Asia/Bangkok' as const;
export const DEFAULT_LOCALE = 'th-TH' as const;
export const WEEK_STARTS_ON = 1 as const;
export const BUDDHIST_ERA_OFFSET = 543;

export const THAI_WEEKDAYS_SHORT = [
  'จ.',
  'อ.',
  'พ.',
  'พฤ.',
  'ศ.',
  'ส.',
  'อา.',
] as const;

export const THAI_WEEKDAYS_FULL = [
  'วันจันทร์',
  'วันอังคาร',
  'วันพุธ',
  'วันพฤหัสบดี',
  'วันศุกร์',
  'วันเสาร์',
  'วันอาทิตย์',
] as const;

export const THAI_MONTHS_SHORT = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
] as const;

export const THAI_MONTHS_FULL = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
] as const;

export interface BangkokNowParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: WeekdayNumber;
  isoDate: ISODateString;
}

export interface WeekDayInfo {
  isoDate: ISODateString;
  dayOfMonth: number;
  weekday: WeekdayNumber;
  shortWeekday: string;
  fullWeekday: string;
  isToday: boolean;
  isWeekend: boolean;
}

export interface WeekRangeInfo {
  start: ISODateString;
  end: ISODateString;
  days: WeekDayInfo[];
}

export function toBuddhistYear(ceYear: number): number {
  return ceYear + BUDDHIST_ERA_OFFSET;
}

export function formatDisplayYear(ceYear: number, era: CalendarEra = 'BE'): number {
  return era === 'BE' ? toBuddhistYear(ceYear) : ceYear;
}

export function parseISODate(isoDate: ISODateString): {
  year: number;
  month: number;
  day: number;
} {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    throw new Error(`Invalid ISO date string: "${isoDate}"`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return { year, month, day };
}

export function toISODate(year: number, month: number, day: number): ISODateString {
  const yyyy = String(year).padStart(4, '0');
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function addDays(isoDate: ISODateString, days: number): ISODateString {
  const { year, month, day } = parseISODate(isoDate);
  const utcDate = new Date(Date.UTC(year, month - 1, day + days));
  return toISODate(
    utcDate.getUTCFullYear(),
    utcDate.getUTCMonth() + 1,
    utcDate.getUTCDate(),
  );
}

export function getISOWeekday(isoDate: ISODateString): WeekdayNumber {
  const { year, month, day } = parseISODate(isoDate);
  const utcDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return (utcDay === 0 ? 7 : utcDay) as WeekdayNumber;
}

const bangkokFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: DEFAULT_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function getBangkokNowParts(now: Date = new Date()): BangkokNowParts {
  const parts = bangkokFormatter.formatToParts(now);
  const partMap = new Map<string, string>();
  for (const part of parts) {
    if (part.type !== 'literal') {
      partMap.set(part.type, part.value);
    }
  }

  const year = Number(partMap.get('year'));
  const month = Number(partMap.get('month'));
  const day = Number(partMap.get('day'));
  const hour = Number(partMap.get('hour')) % 24;
  const minute = Number(partMap.get('minute'));
  const isoDate = toISODate(year, month, day);
  const weekday = getISOWeekday(isoDate);

  return { year, month, day, hour, minute, weekday, isoDate };
}

export function getTodayInBangkok(now: Date = new Date()): ISODateString {
  return getBangkokNowParts(now).isoDate;
}

export function getWeekRangeMondayFirst(
  referenceDate: ISODateString,
  todayIso: ISODateString = getTodayInBangkok(),
): WeekRangeInfo {
  const weekday = getISOWeekday(referenceDate);
  const start = addDays(referenceDate, -(weekday - WEEK_STARTS_ON));
  const end = addDays(start, 6);

  const days: WeekDayInfo[] = Array.from({ length: 7 }, (_, index) => {
    const isoDate = addDays(start, index);
    const { day } = parseISODate(isoDate);
    const dayWeekday = (index + 1) as WeekdayNumber;
    return {
      isoDate,
      dayOfMonth: day,
      weekday: dayWeekday,
      shortWeekday: THAI_WEEKDAYS_SHORT[index],
      fullWeekday: THAI_WEEKDAYS_FULL[index],
      isToday: isoDate === todayIso,
      isWeekend: dayWeekday >= 6,
    };
  });

  return { start, end, days };
}

export function formatThaiDate(
  isoDate: ISODateString,
  options: { style?: 'full' | 'medium' | 'short'; era?: CalendarEra } = {},
): string {
  const { style = 'medium', era = 'BE' } = options;
  const { year, month, day } = parseISODate(isoDate);
  const weekday = getISOWeekday(isoDate);
  const displayYear = formatDisplayYear(year, era);
  const eraPrefix = era === 'BE' ? 'พ.ศ.' : 'ค.ศ.';

  if (style === 'full') {
    return `${THAI_WEEKDAYS_FULL[weekday - 1]}ที่ ${day} ${THAI_MONTHS_FULL[month - 1]} ${eraPrefix} ${displayYear}`;
  }

  if (style === 'short') {
    return `${day} ${THAI_MONTHS_SHORT[month - 1]} ${displayYear}`;
  }

  return `${day} ${THAI_MONTHS_FULL[month - 1]} ${displayYear}`;
}

export function formatThaiMonthYear(
  year: number,
  month: number,
  era: CalendarEra = 'BE',
): string {
  const eraPrefix = era === 'BE' ? 'พ.ศ.' : 'ค.ศ.';
  return `${THAI_MONTHS_FULL[month - 1]} ${eraPrefix} ${formatDisplayYear(year, era)}`;
}

export function formatWeekRangeThai(
  startIso: ISODateString,
  endIso: ISODateString,
  era: CalendarEra = 'BE',
): string {
  const start = parseISODate(startIso);
  const end = parseISODate(endIso);
  const startYear = formatDisplayYear(start.year, era);
  const endYear = formatDisplayYear(end.year, era);
  const startMonthShort = THAI_MONTHS_SHORT[start.month - 1];
  const endMonthShort = THAI_MONTHS_SHORT[end.month - 1];

  if (start.year === end.year && start.month === end.month) {
    return `${start.day} – ${end.day} ${endMonthShort} ${endYear}`;
  }

  if (start.year === end.year) {
    return `${start.day} ${startMonthShort} – ${end.day} ${endMonthShort} ${endYear}`;
  }

  return `${start.day} ${startMonthShort} ${startYear} – ${end.day} ${endMonthShort} ${endYear}`;
}

export function formatSemesterDateRange(
  startDate?: ISODateString,
  endDate?: ISODateString,
  era: CalendarEra = 'BE',
): string | null {
  if (startDate && endDate) {
    return formatWeekRangeThai(startDate, endDate, era);
  }
  if (startDate) {
    return `เริ่ม ${formatThaiDate(startDate, { style: 'short', era })}`;
  }
  if (endDate) {
    return `ถึง ${formatThaiDate(endDate, { style: 'short', era })}`;
  }
  return null;
}

export function getThaiGreeting(hour: number): string {
  if (hour >= 5 && hour < 12) {
    return 'สวัสดีตอนเช้า';
  }
  if (hour >= 12 && hour < 17) {
    return 'สวัสดีตอนบ่าย';
  }
  if (hour >= 17 && hour < 21) {
    return 'สวัสดีตอนเย็น';
  }
  return 'สวัสดีตอนดึก';
}
