import { dailyTarget, formatGrams } from './calc.ts';
import { isDateKey } from './dates.ts';
import { SETTINGS_ID, type Food, type LogEntry, type Settings } from './types.ts';

export interface BackupSettings {
  target_weight_lb: number;
  protein_ratio: number;
  /** Derived from weight × ratio. Recomputed on import. */
  daily_target_g: number;
}

export interface BackupFile {
  app: 'protein-log';
  version: 1;
  exported_at: string;
  settings: BackupSettings;
  foods: Food[];
  entries: LogEntry[];
}

export type ParseResult = { ok: true; backup: BackupFile } | { ok: false; error: string };

const MAX_FOODS = 5_000;
const MAX_ENTRIES = 100_000;

export function buildBackup(
  settings: Settings,
  foods: Food[],
  entries: LogEntry[],
  now: Date,
): BackupFile {
  return {
    app: 'protein-log',
    version: 1,
    exported_at: now.toISOString(),
    settings: {
      target_weight_lb: settings.target_weight_lb,
      protein_ratio: settings.protein_ratio,
      daily_target_g: dailyTarget(settings.target_weight_lb, settings.protein_ratio),
    },
    foods: [...foods].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
    entries: [...entries].sort((a, b) => a.logged_at.localeCompare(b.logged_at) || a.id.localeCompare(b.id)),
  };
}

export function backupFilename(dateKey: string, extension: 'json' | 'csv'): string {
  return `protein-log-${dateKey}.${extension}`;
}

export function parseBackup(text: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'That file is not valid JSON.' };
  }
  try {
    return { ok: true, backup: readBackup(raw) };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not read that backup.';
    return { ok: false, error: message };
  }
}

function readBackup(raw: unknown): BackupFile {
  const record = expectRecord(raw, 'Backup');
  if (record.app !== undefined && record.app !== 'protein-log') {
    throw new Error('This file is not a Protein Log backup.');
  }
  if (record.version !== 1) {
    throw new Error('This backup version is not supported.');
  }
  const settingsRaw = expectRecord(record.settings, 'Settings');
  const weight = expectNumber(settingsRaw.target_weight_lb, 'Target weight', { min: 1, max: 1000 });
  const ratio = expectNumber(settingsRaw.protein_ratio, 'Protein ratio', { min: 0.1, max: 5 });
  const foodsRaw = expectArray(record.foods, 'Foods');
  const entriesRaw = expectArray(record.entries, 'Entries');
  if (foodsRaw.length > MAX_FOODS) throw new Error('That backup has too many foods.');
  if (entriesRaw.length > MAX_ENTRIES) throw new Error('That backup has too many entries.');

  const foods = foodsRaw.map((item, index) => readFood(item, index));
  const entries = entriesRaw.map((item, index) => readEntry(item, index));
  assertUnique(foods.map((food) => food.id), 'food');
  assertUnique(entries.map((entry) => entry.id), 'entry');

  const exportedAt = typeof record.exported_at === 'string' ? record.exported_at : new Date().toISOString();
  return {
    app: 'protein-log',
    version: 1,
    exported_at: exportedAt,
    settings: {
      target_weight_lb: weight,
      protein_ratio: ratio,
      daily_target_g: dailyTarget(weight, ratio),
    },
    foods,
    entries,
  };
}

function readFood(raw: unknown, index: number): Food {
  const record = expectRecord(raw, `Food ${index + 1}`);
  return {
    id: expectId(record.id, `Food ${index + 1}`),
    name: expectText(record.name, `Food ${index + 1} name`, { min: 1, max: 60 }),
    serving_label: expectText(record.serving_label ?? '', `Food ${index + 1} serving`, { min: 0, max: 40 }),
    protein_per_serving: expectNumber(record.protein_per_serving, `Food ${index + 1} protein`, {
      min: 0.1,
      max: 500,
    }),
    active: expectBoolean(record.active, `Food ${index + 1}`),
    sort_order: expectNumber(record.sort_order, `Food ${index + 1} order`, { min: -100000, max: 100000 }),
  };
}

function readEntry(raw: unknown, index: number): LogEntry {
  const record = expectRecord(raw, `Entry ${index + 1}`);
  const label = `Entry ${index + 1}`;
  const dateKey = expectText(record.date_key, `${label} date`, { min: 10, max: 10 });
  if (!isDateKey(dateKey)) throw new Error(`${label} has a bad date.`);
  const loggedAt = expectText(record.logged_at, `${label} time`, { min: 4, max: 40 });
  if (!Number.isFinite(new Date(loggedAt).getTime())) throw new Error(`${label} has a bad time.`);
  const foodId = record.food_id === null ? null : expectId(record.food_id, label);
  return {
    id: expectId(record.id, label),
    logged_at: loggedAt,
    date_key: dateKey,
    food_id: foodId,
    food_name: expectText(record.food_name, `${label} food`, { min: 1, max: 60 }),
    serving_label: expectText(record.serving_label ?? '', `${label} serving`, { min: 0, max: 40 }),
    servings: expectNumber(record.servings, `${label} servings`, { min: 0.01, max: 100 }),
    protein_g: expectNumber(record.protein_g, `${label} protein`, { min: 0, max: 5000 }),
    note: expectText(record.note ?? '', `${label} note`, { min: 0, max: 140 }),
  };
}

export function settingsFromBackup(backup: BackupFile): Settings {
  return {
    id: SETTINGS_ID,
    target_weight_lb: backup.settings.target_weight_lb,
    protein_ratio: backup.settings.protein_ratio,
  };
}

function csvCell(value: string | number): string {
  const raw = String(value);
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) return `"${safe.replaceAll('"', '""')}"`;
  return safe;
}

export function entriesToCsv(entries: LogEntry[]): string {
  const header = ['date', 'time', 'food', 'servings', 'protein_g', 'note'];
  const sorted = [...entries].sort((a, b) => a.logged_at.localeCompare(b.logged_at) || a.id.localeCompare(b.id));
  const lines = [header.join(',')];
  for (const entry of sorted) {
    const logged = new Date(entry.logged_at);
    const time = `${String(logged.getHours()).padStart(2, '0')}:${String(logged.getMinutes()).padStart(2, '0')}`;
    lines.push(
      [
        entry.date_key,
        time,
        entry.food_name,
        formatGrams(entry.servings),
        formatGrams(entry.protein_g),
        entry.note,
      ]
        .map(csvCell)
        .join(','),
    );
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

function expectRecord(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${label} is missing or not an object.`);
  }
  return value as Record<string, unknown>;
}

function expectArray(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`${label} is missing.`);
  return value;
}

function expectBoolean(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') throw new Error(`${label} is missing an on/off flag.`);
  return value;
}

function expectId(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '' || value.length > 80) {
    throw new Error(`${label} has a bad id.`);
  }
  return value;
}

function expectText(value: unknown, label: string, bounds: { min: number; max: number }): string {
  if (typeof value !== 'string') throw new Error(`${label} is missing.`);
  const text = value.trim();
  if (text.length < bounds.min || text.length > bounds.max) {
    throw new Error(`${label} is the wrong length.`);
  }
  return text;
}

function expectNumber(value: unknown, label: string, bounds: { min: number; max: number }): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`${label} must be a number.`);
  if (value < bounds.min || value > bounds.max) throw new Error(`${label} is out of range.`);
  return value;
}

function assertUnique(ids: string[], label: string): void {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) throw new Error(`Two ${label}s share an id.`);
    seen.add(id);
  }
}
