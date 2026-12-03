import type { AppState } from '../app-state.ts';
import { formatGrams, parsePositive, proteinFor } from '../domain/calc.ts';
import type { LogEntry } from '../domain/types.ts';

export function sheetPreview(state: AppState): string {
  const sheet = state.sheet;
  if (!sheet) return '';
  if (sheet.kind === 'servings') {
    const food = state.foods.find((item) => item.id === sheet.foodId);
    const servings = parsePositive(sheet.servings);
    if (!food || servings === null || servings > 100) return 'Enter how many servings.';
    return `${formatGrams(servings)} × ${formatGrams(food.protein_per_serving)} g = ${formatGrams(proteinFor(food.protein_per_serving, servings))} g`;
  }
  if (sheet.kind === 'custom') {
    const grams = parsePositive(sheet.grams);
    if (grams === null || grams > 2000) return 'Enter the protein grams.';
    return `${formatGrams(grams)} g`;
  }
  if (sheet.kind === 'entry') {
    const entry = state.entries.find((item) => item.id === sheet.entryId);
    if (!entry) return '';
    if (sheet.mode === 'custom') {
      const grams = parsePositive(sheet.grams);
      if (grams === null || grams > 2000) return 'Enter the protein grams.';
      return `${formatGrams(grams)} g`;
    }
    const servings = parsePositive(sheet.servings);
    const per = perServing(entry, state);
    if (servings === null || servings > 100) return 'Enter how many servings.';
    return `${formatGrams(servings)} × ${formatGrams(per)} g = ${formatGrams(proteinFor(per, servings))} g`;
  }
  const protein = parsePositive(sheet.protein);
  if (protein === null || protein > 500) return 'Protein per serving.';
  return `${formatGrams(protein)} g per serving`;
}

export function sheetSubmitLabel(state: AppState): string {
  const sheet = state.sheet;
  if (!sheet) return 'Save';
  if (sheet.kind === 'servings' || sheet.kind === 'custom') {
    const grams = previewGrams(state);
    return grams === null ? 'Add' : `Add ${formatGrams(grams)} g`;
  }
  if (sheet.kind === 'entry') return 'Save entry';
  return sheet.foodId ? 'Save food' : 'Add food';
}

export function perServing(entry: LogEntry, state: AppState): number {
  if (entry.food_id) {
    const food = state.foods.find((item) => item.id === entry.food_id);
    if (food) return food.protein_per_serving;
  }
  if (entry.servings > 0) return entry.protein_g / entry.servings;
  return entry.protein_g;
}

function previewGrams(state: AppState): number | null {
  const sheet = state.sheet;
  if (!sheet) return null;
  if (sheet.kind === 'servings') {
    const food = state.foods.find((item) => item.id === sheet.foodId);
    const servings = parsePositive(sheet.servings);
    if (!food || servings === null || servings > 100) return null;
    return proteinFor(food.protein_per_serving, servings);
  }
  if (sheet.kind === 'custom') {
    const grams = parsePositive(sheet.grams);
    if (grams === null || grams > 2000) return null;
    return grams;
  }
  return null;
}
