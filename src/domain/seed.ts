import { createId } from './ids.ts';
import { SETTINGS_ID, type Food, type Settings } from './types.ts';

export const DEFAULT_WEIGHT_LB = 175;
export const DEFAULT_RATIO = 0.9;

/** Grams of protein per serving, from the user's spreadsheet. Beef is its own row. */
export const SEED_DEFINITIONS = [
  ['Bagel', '1 bagel', 11],
  ['Chicken breast', '1/2 breast', 25],
  ['Beef', '1/3 lb', 25],
  ['Yogurt', '1 cup', 20],
  ['Cheddar', '100 g', 25],
  ['Protein powder', '1 scoop', 12.5],
  ['Beef stick', '1 stick', 10],
  ['Egg', '1 egg', 6],
  ['Beef jerky', '1 serving', 10],
  ['Black beans', '1/2 can', 8],
  ['Milk', '1 cup', 9],
] as const;

export function createSeedFoods(id: () => string = createId): Food[] {
  return SEED_DEFINITIONS.map(([name, servingLabel, protein], sortOrder) => ({
    id: id(),
    name,
    serving_label: servingLabel,
    protein_per_serving: protein,
    active: true,
    sort_order: sortOrder,
  }));
}

export function defaultSettings(): Settings {
  return {
    id: SETTINGS_ID,
    target_weight_lb: DEFAULT_WEIGHT_LB,
    protein_ratio: DEFAULT_RATIO,
  };
}
