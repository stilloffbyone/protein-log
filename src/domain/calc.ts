import { addDays, eachDate } from './dates.ts';
import type { DayPoint, Food, LogEntry, Meta, Progress } from './types.ts';

const MET_EPSILON = 1e-4;

export function roundTo(value: number, places: number): number {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

export function formatGrams(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = roundTo(value, 2);
  return rounded.toFixed(2).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
}

export function parsePositive(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (!/^(?:\d+\.\d+|\d+|\.\d+)$/.test(normalized)) return null;
  const value = Number(normalized);
  if (!Number.isFinite(value) || value <= 0) return null;
  return value;
}

/** Daily protein target in grams. Weight (lb) times grams of protein per pound. */
export function dailyTarget(weightLb: number, ratio: number): number {
  return roundTo(weightLb * ratio, 4);
}

export function proteinFor(proteinPerServing: number, servings: number): number {
  return roundTo(proteinPerServing * servings, 4);
}

export function totalForDate(entries: LogEntry[], dateKey: string): number {
  const total = entries.reduce((sum, entry) => (entry.date_key === dateKey ? sum + entry.protein_g : sum), 0);
  return roundTo(total, 4);
}

export function progress(total: number, target: number): Progress {
  const safeTotal = Number.isFinite(total) ? total : 0;
  const safeTarget = Number.isFinite(target) && target > 0 ? target : 0;
  const remaining = Math.max(0, roundTo(safeTarget - safeTotal, 4));
  const surplus = Math.max(0, roundTo(safeTotal - safeTarget, 4));
  const percent = safeTarget > 0 ? (safeTotal / safeTarget) * 100 : 0;
  const ring = safeTarget > 0 ? Math.min(1, Math.max(0, safeTotal / safeTarget)) : 0;
  const met = safeTarget > 0 && safeTotal + MET_EPSILON >= safeTarget;
  return { total: safeTotal, target: safeTarget, remaining, surplus, percent, ring, met };
}

export function dailySeries(entries: LogEntry[], start: string, end: string): DayPoint[] {
  const totals = new Map<string, number>();
  for (const entry of entries) {
    if (entry.date_key < start || entry.date_key > end) continue;
    totals.set(entry.date_key, (totals.get(entry.date_key) ?? 0) + entry.protein_g);
  }
  return eachDate(start, end).map((date) => ({ date, grams: roundTo(totals.get(date) ?? 0, 4) }));
}

export function seriesEnding(todayKey: string, days: number): { start: string; end: string } {
  return { start: addDays(todayKey, -(days - 1)), end: todayKey };
}

export function averageGrams(points: DayPoint[]): number {
  if (points.length === 0) return 0;
  const sum = points.reduce((total, point) => total + point.grams, 0);
  return roundTo(sum / points.length, 4);
}

export function daysAtTarget(points: DayPoint[], target: number): number {
  return points.filter((point) => progress(point.grams, target).met).length;
}

export function sortedFoods(foods: Food[]): Food[] {
  return [...foods].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
}

export function activeFoods(foods: Food[]): Food[] {
  return sortedFoods(foods).filter((food) => food.active);
}

export function moveFood(foods: Food[], id: string, direction: -1 | 1): Food[] {
  const sorted = sortedFoods(foods);
  const index = sorted.findIndex((food) => food.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= sorted.length) return foods;
  const next = sorted.slice();
  const [item] = next.splice(index, 1);
  if (!item) return foods;
  next.splice(target, 0, item);
  return next.map((food, sortOrder) => ({ ...food, sort_order: sortOrder }));
}

const DAY_MS = 24 * 60 * 60 * 1000;
export const BACKUP_REMINDER_DAYS = 7;

export interface BackupReminder {
  due: boolean;
  lastExportAt: string | null;
  /** Whole days since the last export, or null when the user has never exported. */
  daysSinceExport: number | null;
}

export function backupReminder(meta: Meta, now: Date): BackupReminder {
  if (meta.last_export_at) {
    const ageMs = now.getTime() - new Date(meta.last_export_at).getTime();
    const daysSinceExport = Math.floor(ageMs / DAY_MS);
    return {
      due: ageMs >= BACKUP_REMINDER_DAYS * DAY_MS,
      lastExportAt: meta.last_export_at,
      daysSinceExport,
    };
  }
  const sinceInstall = now.getTime() - new Date(meta.installed_at).getTime();
  return {
    due: sinceInstall >= BACKUP_REMINDER_DAYS * DAY_MS,
    lastExportAt: null,
    daysSinceExport: null,
  };
}
