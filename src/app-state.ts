import type { BackupFile } from './domain/backup.ts';
import type { Food, LogEntry, Meta, Settings } from './domain/types.ts';

export type Screen = 'today' | 'trends' | 'foods' | 'settings';
export type TrendRange = 7 | 30 | 90;

export interface ServingsSheet {
  kind: 'servings';
  foodId: string;
  servings: string;
  note: string;
  error: string | null;
}

export interface CustomSheet {
  kind: 'custom';
  name: string;
  grams: string;
  note: string;
  error: string | null;
}

export interface EntrySheet {
  kind: 'entry';
  entryId: string;
  mode: 'food' | 'custom';
  name: string;
  servings: string;
  grams: string;
  note: string;
  error: string | null;
}

export interface FoodSheet {
  kind: 'food';
  foodId: string | null;
  name: string;
  servingLabel: string;
  protein: string;
  error: string | null;
}

export type Sheet = ServingsSheet | CustomSheet | EntrySheet | FoodSheet;

export type Toast =
  | { kind: 'add'; message: string; entry: LogEntry }
  | { kind: 'delete'; message: string; entry: LogEntry }
  | { kind: 'info'; message: string };

export type Confirm =
  | { kind: 'import'; backup: BackupFile }
  | { kind: 'delete-food'; foodId: string; name: string };

export interface AppState {
  booting: boolean;
  fatal: string | null;
  screen: Screen;
  dateKey: string;
  trendRange: TrendRange;
  trendFocus: string | null;
  foods: Food[];
  entries: LogEntry[];
  settings: Settings;
  meta: Meta;
  sheet: Sheet | null;
  toast: Toast | null;
  confirm: Confirm | null;
  settingsWeight: string;
  settingsRatio: string;
  settingsError: string | null;
}

export function sheetField(sheet: Sheet, field: string, value: string): void {
  if (field === 'note' && sheet.kind !== 'food') {
    sheet.note = value;
    return;
  }
  if (sheet.kind === 'servings' && field === 'servings') sheet.servings = value;
  if (sheet.kind === 'custom') {
    if (field === 'name') sheet.name = value;
    if (field === 'grams') sheet.grams = value;
  }
  if (sheet.kind === 'entry') {
    if (field === 'name') sheet.name = value;
    if (field === 'servings') sheet.servings = value;
    if (field === 'grams') sheet.grams = value;
  }
  if (sheet.kind === 'food') {
    if (field === 'name') sheet.name = value;
    if (field === 'servingLabel') sheet.servingLabel = value;
    if (field === 'protein') sheet.protein = value;
  }
}
