import { describe, expect, it } from 'vitest';
import {
  formatThaiDate,
  formatThaiMonthYear,
  formatWeekRangeThai,
  getBangkokNowParts,
  getTodayInBangkok,
  getWeekRangeMondayFirst,
  THAI_WEEKDAYS_SHORT,
  toBuddhistYear,
} from '@/utils';

describe('Thai Buddhist Era & Asia/Bangkok date utilities', () => {
  it('converts Common Era year to Buddhist Era year (+543)', () => {
    expect(toBuddhistYear(2026)).toBe(2569);
    expect(toBuddhistYear(2027)).toBe(2570);
  });

  it('computes today in Asia/Bangkok across UTC midnight rollover', () => {
    // 2026-12-04 20:30 UTC is 2026-12-05 03:30 ICT (UTC+7)
    const utcMoment = new Date('2026-12-04T20:30:00Z');
    expect(getTodayInBangkok(utcMoment)).toBe('2026-12-05');

    const parts = getBangkokNowParts(utcMoment);
    expect(parts.year).toBe(2026);
    expect(parts.month).toBe(12);
    expect(parts.day).toBe(5);
    expect(parts.hour).toBe(3);
    expect(parts.minute).toBe(30);
    expect(parts.weekday).toBe(6); // Saturday
  });

  it('calculates Monday-first week range when reference day is Sunday', () => {
    const week = getWeekRangeMondayFirst('2026-12-06', '2026-12-05');

    expect(week.start).toBe('2026-11-30');
    expect(week.end).toBe('2026-12-06');
    expect(week.days).toHaveLength(7);
    expect(week.days.map((d) => d.shortWeekday)).toEqual([...THAI_WEEKDAYS_SHORT]);
    expect(week.days[0].isoDate).toBe('2026-11-30');
    expect(week.days[0].weekday).toBe(1);
    expect(week.days[6].isoDate).toBe('2026-12-06');
    expect(week.days[6].weekday).toBe(7);
    expect(week.days[5].isToday).toBe(true); // 2026-12-05
  });

  it('formats full Thai B.E. dates and month-year headers accurately', () => {
    expect(
      formatThaiDate('2026-12-05', { style: 'full', era: 'BE' }),
    ).toBe('วันเสาร์ที่ 5 ธันวาคม พ.ศ. 2569');
    expect(
      formatThaiDate('2026-12-05', { style: 'short', era: 'BE' }),
    ).toBe('5 ธ.ค. 2569');
    expect(formatThaiMonthYear(2026, 12, 'BE')).toBe('ธันวาคม พ.ศ. 2569');
  });

  it('formats Thai B.E. week ranges across month and year boundaries', () => {
    expect(formatWeekRangeThai('2026-12-07', '2026-12-13', 'BE')).toBe(
      '7 – 13 ธ.ค. 2569',
    );
    expect(formatWeekRangeThai('2026-11-30', '2026-12-06', 'BE')).toBe(
      '30 พ.ย. – 6 ธ.ค. 2569',
    );
    expect(formatWeekRangeThai('2026-12-28', '2027-01-03', 'BE')).toBe(
      '28 ธ.ค. 2569 – 3 ม.ค. 2570',
    );
  });
});
