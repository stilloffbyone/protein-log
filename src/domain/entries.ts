import { proteinFor, roundTo } from './calc.ts';
import { timestampForDateKey } from './dates.ts';
import { createId } from './ids.ts';
import type { Food, LogEntry } from './types.ts';

export function entryFromFood(
  food: Food,
  servings: number,
  note: string,
  dateKey: string,
  now: Date,
  id: string = createId(),
): LogEntry {
  return {
    id,
    logged_at: timestampForDateKey(dateKey, now),
    date_key: dateKey,
    food_id: food.id,
    food_name: food.name,
    serving_label: food.serving_label,
    servings,
    protein_g: proteinFor(food.protein_per_serving, servings),
    note: note.trim(),
  };
}

export function entryFromCustom(
  name: string,
  grams: number,
  note: string,
  dateKey: string,
  now: Date,
  id: string = createId(),
): LogEntry {
  const label = name.trim() || 'Custom';
  return {
    id,
    logged_at: timestampForDateKey(dateKey, now),
    date_key: dateKey,
    food_id: null,
    food_name: label,
    serving_label: 'custom',
    servings: 1,
    protein_g: roundTo(grams, 4),
    note: note.trim(),
  };
}

export function withServings(entry: LogEntry, servings: number, proteinPerServing: number, note: string): LogEntry {
  return {
    ...entry,
    servings,
    protein_g: proteinFor(proteinPerServing, servings),
    note: note.trim(),
  };
}
