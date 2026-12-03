const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isDateKey(value: string): boolean {
  if (!DATE_KEY.test(value)) return false;
  const date = parseDateKey(value);
  return dateKeyFromDate(date) === value;
}

export function dateKeyFromDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateKey(dateKey: string): Date {
  const match = DATE_KEY.exec(dateKey);
  const year = Number(match?.[1] ?? 1970);
  const month = Number(match?.[2] ?? 1);
  const day = Number(match?.[3] ?? 1);
  return new Date(year, month - 1, day);
}

export function addDays(dateKey: string, days: number): string {
  const date = parseDateKey(dateKey);
  date.setDate(date.getDate() + days);
  return dateKeyFromDate(date);
}

export function eachDate(start: string, end: string): string[] {
  if (end < start) return [];
  const dates: string[] = [];
  let cursor = start;
  while (cursor <= end) {
    dates.push(cursor);
    cursor = addDays(cursor, 1);
    if (dates.length > 4000) break;
  }
  return dates;
}

/** Stamp the current clock time onto a chosen calendar day, in the local timezone. */
export function timestampForDateKey(dateKey: string, now: Date): string {
  const day = parseDateKey(dateKey);
  const stamped = new Date(
    day.getFullYear(),
    day.getMonth(),
    day.getDate(),
    now.getHours(),
    now.getMinutes(),
    now.getSeconds(),
    now.getMilliseconds(),
  );
  return stamped.toISOString();
}
