import { describe, expect, it } from 'vitest';
import {
  activeFoods,
  averageGrams,
  backupReminder,
  dailySeries,
  dailyTarget,
  daysAtTarget,
  formatGrams,
  moveFood,
  parsePositive,
  progress,
  proteinFor,
  seriesEnding,
  totalForDate,
} from '../src/domain/calc.ts';
import { entryFromCustom, entryFromFood, withServings } from '../src/domain/entries.ts';
import { SEED_DEFINITIONS, createSeedFoods } from '../src/domain/seed.ts';
import type { Food, LogEntry, Meta } from '../src/domain/types.ts';

function entry(partial: Partial<LogEntry> & Pick<LogEntry, 'date_key' | 'protein_g'>): LogEntry {
  return {
    id: partial.id ?? partial.date_key + partial.protein_g,
    logged_at: partial.logged_at ?? `${partial.date_key}T12:00:00.000Z`,
    date_key: partial.date_key,
    food_id: partial.food_id ?? null,
    food_name: partial.food_name ?? 'Meal',
    serving_label: partial.serving_label ?? 'custom',
    servings: partial.servings ?? 1,
    protein_g: partial.protein_g,
    note: partial.note ?? '',
  };
}

describe('daily target and grams', () => {
  it('uses 175 lb at 0.9 g/lb for 157.5 g', () => {
    expect(dailyTarget(175, 0.9)).toBe(157.5);
  });

  it('formats grams without trailing zeros', () => {
    expect(formatGrams(11)).toBe('11');
    expect(formatGrams(18.5)).toBe('18.5');
    expect(formatGrams(9.25)).toBe('9.25');
    expect(formatGrams(9.5)).toBe('9.5');
    expect(formatGrams(157.5)).toBe('157.5');
  });

  it('parses positive decimals, including a comma', () => {
    expect(parsePositive('0.5')).toBe(0.5);
    expect(parsePositive('1,5')).toBe(1.5);
    expect(parsePositive('.5')).toBe(0.5);
    expect(parsePositive('0')).toBeNull();
    expect(parsePositive('-1')).toBeNull();
    expect(parsePositive('')).toBeNull();
    expect(parsePositive('1.2.3')).toBeNull();
  });

  it('multiplies servings by protein per serving', () => {
    expect(proteinFor(18.5, 2)).toBe(37);
    expect(proteinFor(25, 0.5)).toBe(12.5);
  });
});

describe('progress', () => {
  it('reports remaining, surplus, percent, and whether the target is met', () => {
    const under = progress(11, 157.5);
    expect(under.remaining).toBe(146.5);
    expect(under.surplus).toBe(0);
    expect(under.met).toBe(false);
    expect(Math.round(under.percent)).toBe(7);
    expect(under.ring).toBeCloseTo(11 / 157.5);

    const met = progress(157.5, 157.5);
    expect(met.met).toBe(true);
    expect(met.ring).toBe(1);

    const over = progress(170, 157.5);
    expect(over.met).toBe(true);
    expect(over.surplus).toBe(12.5);
    expect(over.ring).toBe(1);
  });

  it('treats float dust as meeting the target', () => {
    expect(progress(157.499999, 157.5).met).toBe(true);
    expect(progress(157.4, 157.5).met).toBe(false);
  });
});

describe('daily series', () => {
  const entries = [
    entry({ date_key: '2026-12-01', protein_g: 10 }),
    entry({ date_key: '2026-12-01', protein_g: 5, id: 'b' }),
    entry({ date_key: '2026-12-03', protein_g: 20 }),
    entry({ date_key: '2026-11-30', protein_g: 99 }),
  ];

  it('fills missing days with zero and ignores days outside the range', () => {
    expect(dailySeries(entries, '2026-12-01', '2026-12-03')).toEqual([
      { date: '2026-12-01', grams: 15 },
      { date: '2026-12-02', grams: 0 },
      { date: '2026-12-03', grams: 20 },
    ]);
    expect(totalForDate(entries, '2026-12-01')).toBe(15);
  });

  it('counts days at target and averages zeros into the 7-day mean', () => {
    const points = dailySeries(
      [entry({ date_key: '2026-12-07', protein_g: 70 })],
      '2026-12-01',
      '2026-12-07',
    );
    expect(points).toHaveLength(7);
    expect(daysAtTarget(points, 50)).toBe(1);
    expect(averageGrams(points)).toBe(10);
    expect(seriesEnding('2026-12-07', 7)).toEqual({ start: '2026-12-01', end: '2026-12-07' });
  });
});

describe('foods', () => {
  const foods: Food[] = [
    { id: 'a', name: 'A', serving_label: '1', protein_per_serving: 1, active: true, sort_order: 0 },
    { id: 'b', name: 'B', serving_label: '1', protein_per_serving: 1, active: false, sort_order: 1 },
    { id: 'c', name: 'C', serving_label: '1', protein_per_serving: 1, active: true, sort_order: 2 },
  ];

  it('moves a food and rewrites sort order', () => {
    const moved = moveFood(foods, 'a', 1);
    expect(moved.map((food) => food.id)).toEqual(['b', 'a', 'c']);
    expect(moved.map((food) => food.sort_order)).toEqual([0, 1, 2]);
    expect(moveFood(foods, 'a', -1)).toBe(foods);
  });

  it('hides inactive foods from the quick-add list', () => {
    expect(activeFoods(foods).map((food) => food.id)).toEqual(['a', 'c']);
  });
});

describe('entries', () => {
  it('snapshots the food and stores protein for that serving count', () => {
    const food = createSeedFoods(() => 'powder').find((item) => item.name === 'Protein powder');
    expect(food).toBeTruthy();
    const now = new Date(2026, 11, 3, 23, 30, 0);
    const logged = entryFromFood(food!, 2, ' shake ', '2026-12-03', now, 'e1');
    expect(logged.protein_g).toBe(25);
    expect(logged.food_name).toBe('Protein powder');
    expect(logged.note).toBe('shake');
    expect(logged.date_key).toBe('2026-12-03');
    expect(new Date(logged.logged_at).getHours()).toBe(23);
  });

  it('keeps a custom amount when the name is blank', () => {
    const logged = entryFromCustom('  ', 30, '', '2026-12-03', new Date(2026, 11, 3, 8, 0, 0), 'c1');
    expect(logged.food_id).toBeNull();
    expect(logged.food_name).toBe('Custom');
    expect(logged.protein_g).toBe(30);
    expect(withServings(logged, 2, 10, 'later').protein_g).toBe(20);
  });
});

describe('seed foods', () => {
  it('matches the spreadsheet, with beef split onto its own row', () => {
    expect(SEED_DEFINITIONS).toEqual([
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
    ]);
  });
});

describe('backup reminder', () => {
  const installed = '2026-01-01T00:00:00.000Z';

  it('waits 7 days before reminding someone who has never exported', () => {
    const meta: Meta = { id: 'meta', installed_at: installed, last_export_at: null };
    expect(backupReminder(meta, new Date('2026-01-07T23:00:00.000Z')).due).toBe(false);
    expect(backupReminder(meta, new Date('2026-01-08T00:00:00.000Z')).due).toBe(true);
  });

  it('reminds again 7 days after the last export', () => {
    const meta: Meta = { id: 'meta', installed_at: installed, last_export_at: '2026-02-01T00:00:00.000Z' };
    const early = backupReminder(meta, new Date('2026-02-07T00:00:00.000Z'));
    const due = backupReminder(meta, new Date('2026-02-08T00:00:00.000Z'));
    expect(early.due).toBe(false);
    expect(early.daysSinceExport).toBe(6);
    expect(due.due).toBe(true);
    expect(due.daysSinceExport).toBe(7);
  });
});
