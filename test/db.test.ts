import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildBackup } from '../src/domain/backup.ts';
import { entryFromFood } from '../src/domain/entries.ts';
import { DEFAULT_RATIO, DEFAULT_WEIGHT_LB, createSeedFoods } from '../src/domain/seed.ts';
import { createDatabase } from '../src/data/db.ts';

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

describe('indexedDB log', () => {
  it('seeds foods and the default target the first time it opens', async () => {
    const db = createDatabase();
    const first = await db.load();
    const second = await db.load();
    expect(first.foods).toHaveLength(11);
    const pairs = (foods: { name: string; protein_per_serving: number; sort_order: number }[]) =>
      [...foods]
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((food) => [food.name, food.protein_per_serving]);
    expect(pairs(first.foods)).toEqual(pairs(createSeedFoods()));
    expect(first.settings).toMatchObject({ target_weight_lb: DEFAULT_WEIGHT_LB, protein_ratio: DEFAULT_RATIO });
    expect(first.meta.last_export_at).toBeNull();
    expect(second.foods).toHaveLength(11);
    expect(second.meta.installed_at).toBe(first.meta.installed_at);
  });

  it('keeps an entry after the connection is reopened', async () => {
    const db = createDatabase();
    const loaded = await db.load();
    const bagel = loaded.foods.find((food) => food.name === 'Bagel');
    expect(bagel).toBeTruthy();
    const entry = entryFromFood(bagel!, 1, 'toasted', '2026-12-03', new Date(2026, 11, 3, 8, 0, 0), 'entry-1');
    await db.putEntry(entry);
    db.close();
    const again = await createDatabase().load();
    expect(again.entries).toEqual([entry]);
  });

  it('replaces foods and entries without forgetting when the app was installed', async () => {
    const db = createDatabase();
    const original = await db.load();
    const foods = createSeedFoods(() => 'only');
    const backup = buildBackup(
      { id: 'settings', target_weight_lb: 200, protein_ratio: 1 },
      foods,
      [],
      new Date(),
    );
    await db.replaceAll(backup);
    await db.markExported('2026-12-03T00:00:00.000Z');
    const loaded = await db.load();
    expect(loaded.foods).toHaveLength(1);
    expect(loaded.entries).toEqual([]);
    expect(loaded.settings.target_weight_lb).toBe(200);
    expect(loaded.meta.installed_at).toBe(original.meta.installed_at);
    expect(loaded.meta.last_export_at).toBe('2026-12-03T00:00:00.000Z');
    await db.deleteFood('only');
    expect((await db.load()).foods).toEqual([]);
  });
});
