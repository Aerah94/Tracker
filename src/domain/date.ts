import type { IsoDate } from '@/types/tracker';

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const LONG_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const SHORT_WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const LONG_WEEKDAYS = [
  'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
];

export function todayIso(): IsoDate {
  return Temporal.Now.plainDateISO().toString();
}

export function parseDate(iso: IsoDate): Temporal.PlainDate {
  return Temporal.PlainDate.from(iso);
}

export function isValidIsoDate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  try {
    Temporal.PlainDate.from(iso);
    return true;
  } catch {
    return false;
  }
}

export function compareDates(a: IsoDate, b: IsoDate): number {
  return Temporal.PlainDate.compare(parseDate(a), parseDate(b));
}

export function addDays(iso: IsoDate, days: number): IsoDate {
  return parseDate(iso).add({ days }).toString();
}

export function diffDays(from: IsoDate, to: IsoDate): number {
  return parseDate(from).until(parseDate(to), { largestUnit: 'days' }).days;
}

export function addMonthsClamped(iso: IsoDate, months: number): IsoDate {
  return parseDate(iso).add({ months }, { overflow: 'constrain' }).toString();
}

export function clampDayInMonth(year: number, month: number, day: number): IsoDate {
  return Temporal.PlainDate.from(
    { year, month, day },
    { overflow: 'constrain' },
  ).toString();
}

export function getPayWeekStart(date: IsoDate, paydayWeekday = 1): IsoDate {
  const plain = parseDate(date);
  const normalizedWeekday = ((paydayWeekday - 1) % 7) + 1;
  const offset = (plain.dayOfWeek - normalizedWeekday + 7) % 7;
  return plain.subtract({ days: offset }).toString();
}

export function getPayWeekEnd(weekStart: IsoDate): IsoDate {
  return addDays(weekStart, 6);
}

export function isDateInRange(date: IsoDate, start: IsoDate, end: IsoDate): boolean {
  return compareDates(date, start) >= 0 && compareDates(date, end) <= 0;
}

export function formatShortDate(iso: IsoDate, includeWeekday = true): string {
  const d = parseDate(iso);
  const m = SHORT_MONTHS[d.month - 1];
  if (!includeWeekday) return `${m} ${d.day}`;
  const w = SHORT_WEEKDAYS[d.dayOfWeek - 1];
  return `${w}, ${m} ${d.day}`;
}

export function formatFullDate(iso: IsoDate): string {
  const d = parseDate(iso);
  return `${SHORT_MONTHS[d.month - 1]} ${d.day}, ${d.year}`;
}

export function formatWeekRange(weekStart: IsoDate, includeYear = false): string {
  const s = parseDate(weekStart);
  const e = parseDate(getPayWeekEnd(weekStart));
  const sm = SHORT_MONTHS[s.month - 1];
  const em = SHORT_MONTHS[e.month - 1];

  if (s.year !== e.year) {
    return `${sm} ${s.day}, ${s.year} – ${em} ${e.day}, ${e.year}`;
  }
  const suffix = includeYear ? `, ${e.year}` : '';
  if (s.month === e.month) {
    return `${sm} ${s.day}–${e.day}${suffix}`;
  }
  return `${sm} ${s.day} – ${em} ${e.day}${suffix}`;
}

export function formatMonthYear(year: number, month: number): string {
  return `${LONG_MONTHS[month - 1]} ${year}`;
}

export function weekdayName(dayOfWeek: number): string {
  const idx = ((dayOfWeek - 1) % 7 + 7) % 7;
  return LONG_WEEKDAYS[idx];
}

export function getRelativeDueLabel(dueDate: IsoDate, today: IsoDate): string {
  const delta = diffDays(today, dueDate);
  if (delta === 0) return 'Due today';
  if (delta === 1) return 'Due tomorrow';
  if (delta === -1) return '1d overdue';
  if (delta < 0) return `${Math.abs(delta)}d overdue`;
  if (delta <= 7) return `In ${delta}d`;
  return formatShortDate(dueDate, false);
}

/**
 * Returns the starting date of each pay week that intersects the specified calendar month.
 * Every row in the Calendar view aligns 1:1 with a Mon–Sun (or configured) pay week.
 */
export function getMonthCalendarWeeks(
  year: number,
  month: number,
  paydayWeekday = 1,
): IsoDate[] {
  const firstOfMonth = Temporal.PlainDate.from({ year, month, day: 1 });
  const lastOfMonth = Temporal.PlainDate.from({
    year,
    month,
    day: firstOfMonth.daysInMonth,
  });

  const firstWeek = getPayWeekStart(firstOfMonth.toString(), paydayWeekday);
  const lastWeek = getPayWeekStart(lastOfMonth.toString(), paydayWeekday);

  const weeks: IsoDate[] = [];
  let cursor = firstWeek;
  while (compareDates(cursor, lastWeek) <= 0) {
    weeks.push(cursor);
    cursor = addDays(cursor, 7);
  }
  return weeks;
}
