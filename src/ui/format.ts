import { backupReminder, type BackupReminder, formatGrams, progress } from '../domain/calc.ts';
import { addDays, parseDateKey } from '../domain/dates.ts';
import type { DayPoint, Meta, Progress } from '../domain/types.ts';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function formatShortDate(dateKey: string): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(parseDateKey(dateKey));
}

export function formatWeekday(dateKey: string): string {
  return WEEKDAYS[parseDateKey(dateKey).getDay()] ?? '';
}

export function formatMonthDay(dateKey: string): string {
  const date = parseDateKey(dateKey);
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

export function formatClock(iso: string): string {
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function progressStatus(state: Progress): string {
  if (state.target <= 0) return 'Set a daily target in Settings';
  if (state.total <= 0) return `${formatGrams(state.target)} g to go`;
  if (!state.met) return `${formatGrams(state.remaining)} g left`;
  if (state.surplus < 0.05) return 'Target met';
  return `${formatGrams(state.surplus)} g over`;
}

export function backupStatusText(meta: Meta, now: Date): string {
  return describeBackup(backupReminder(meta, now));
}

export function backupBannerText(meta: Meta, now: Date): string {
  const reminder = backupReminder(meta, now);
  if (!reminder.due) return '';
  if (reminder.lastExportAt === null) {
    return 'No backup yet. Export a copy so clearing site data does not wipe the log.';
  }
  return `${describeBackup(reminder)}. Export a fresh copy to Drive.`;
}

export function trendReadout(points: DayPoint[], focus: string | null, target: number, todayKey: string): string {
  const point = points.find((item) => item.date === focus) ?? points[points.length - 1];
  if (!point) return 'No days in this range.';
  const when = point.date === todayKey ? 'Today' : point.date === addDays(todayKey, -1) ? 'Yesterday' : formatShortDate(point.date);
  const state = progress(point.grams, target);
  if (point.grams <= 0) return `${when} · nothing logged`;
  if (!state.met) return `${when} · ${formatGrams(point.grams)} g · ${formatGrams(state.remaining)} g under`;
  if (state.surplus < 0.05) return `${when} · ${formatGrams(point.grams)} g · on target`;
  return `${when} · ${formatGrams(point.grams)} g · ${formatGrams(state.surplus)} g over`;
}

function describeBackup(reminder: BackupReminder): string {
  if (reminder.lastExportAt === null) return 'No backup yet';
  if (reminder.daysSinceExport === null || reminder.daysSinceExport <= 0) return 'Last backup today';
  if (reminder.daysSinceExport === 1) return 'Last backup yesterday';
  return `Last backup ${reminder.daysSinceExport} days ago`;
}
