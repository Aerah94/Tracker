import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonthsClamped,
  clampDayInMonth,
  getMonthCalendarWeeks,
  getPayWeekEnd,
  getPayWeekStart,
} from '@/domain/date';

describe('date utilities', () => {
  it('aligns any day in Mon–Sun to Monday when paydayWeekday=1', () => {
    // 2026-12-14 is Monday, 2026-12-16 is Wednesday, 2026-12-20 is Sunday
    expect(getPayWeekStart('2026-12-14', 1)).toBe('2026-12-14');
    expect(getPayWeekStart('2026-12-16', 1)).toBe('2026-12-14');
    expect(getPayWeekStart('2026-12-20', 1)).toBe('2026-12-14');
    expect(getPayWeekEnd('2026-12-14')).toBe('2026-12-20');
    // Next Monday starts next pay week
    expect(getPayWeekStart('2026-12-21', 1)).toBe('2026-12-21');
  });

  it('supports custom payday weekdays (e.g. Friday=5)', () => {
    // 2026-12-18 is Friday, 2026-12-16 (Wed) belongs to Fri 2026-12-11 .. Thu 2026-12-17
    expect(getPayWeekStart('2026-12-16', 5)).toBe('2026-12-11');
    expect(getPayWeekEnd('2026-12-11')).toBe('2026-12-17');
    expect(getPayWeekStart('2026-12-18', 5)).toBe('2026-12-18');
  });

  it('clamps month-end billing dates cleanly across February and leap years', () => {
    expect(addMonthsClamped('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonthsClamped('2026-01-31', 2)).toBe('2026-03-31');
    expect(addMonthsClamped('2024-01-31', 1)).toBe('2024-02-29'); // leap year
    expect(clampDayInMonth(2026, 2, 30)).toBe('2026-02-28');
    expect(clampDayInMonth(2024, 2, 30)).toBe('2024-02-29');
  });

  it('computes month calendar rows aligned to Mon–Sun pay weeks', () => {
    // Dec 2026: Dec 1 is Tuesday -> first week starts Mon Nov 30; Dec 31 is Thursday -> last week starts Mon Dec 28
    const weeks = getMonthCalendarWeeks(2026, 12, 1);
    expect(weeks[0]).toBe('2026-11-30');
    expect(weeks[weeks.length - 1]).toBe('2026-12-28');
    expect(weeks.length).toBe(5);
    expect(addDays(weeks[weeks.length - 1], 6)).toBe('2027-01-03');
  });
});
