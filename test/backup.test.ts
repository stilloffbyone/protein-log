import { describe, expect, it } from 'vitest';
import { buildBackup, entriesToCsv, parseBackup, settingsFromBackup } from '../src/domain/backup.ts';
import { entryFromCustom, entryFromFood } from '../src/domain/entries.ts';
import { createSeedFoods, defaultSettings } from '../src/domain/seed.ts';
import type { Food, LogEntry } from '../src/domain/types.ts';

const now = new Date(2026, 11, 3, 8, 12, 0);
const food: Food = {
  id: 'bagel',
  name: 'Bagel',
  serving_label: '1 bagel',
  protein_per_serving: 11,
  active: true,
  sort_order: 0,
};

function sample(): { foods: Food[]; entries: LogEntry[] } {
  return {
    foods: [food],
    entries: [
      entryFromFood(food, 1, '', '2026-12-03', now, 'e1'),
      entryFromCustom('Jerky', 10, 'say "hi", please', '2026-12-03', now, 'e2'),
    ],
  };
}

describe('JSON backup', () => {
  it('round-trips foods, entries, and the derived target', () => {
    const { foods, entries } = sample();
    const backup = buildBackup(defaultSettings(), foods, entries, now);
    expect(backup.settings.daily_target_g).toBe(157.5);
    const parsed = parseBackup(JSON.stringify(backup));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.backup.foods).toEqual(foods);
    expect(parsed.backup.entries).toEqual(entries);
    expect(settingsFromBackup(parsed.backup)).toEqual(defaultSettings());
  });

  it('recomputes the target when the file omits or disagrees with it', () => {
    const backup = buildBackup(defaultSettings(), [], [], now);
    const raw = backup as unknown as { settings: { daily_target_g?: number } };
    delete raw.settings.daily_target_g;
    const parsed = parseBackup(JSON.stringify(backup));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.backup.settings.daily_target_g).toBe(157.5);
  });

  it('rejects a file that is not this backup', () => {
    expect(parseBackup('{').ok).toBe(false);
    const version = parseBackup(JSON.stringify({ version: 2 }));
    const other = parseBackup(JSON.stringify({ app: 'other', version: 1 }));
    const duplicate = parseBackup(JSON.stringify(buildBackup(defaultSettings(), [food, { ...food }], [], now)));
    expect(version.ok).toBe(false);
    expect(other.ok).toBe(false);
    expect(duplicate.ok).toBe(false);
    if (version.ok || other.ok || duplicate.ok) return;
    expect(version.error).toMatch(/version/i);
    expect(other.error).toMatch(/not a Protein Log/);
    expect(duplicate.error).toMatch(/id/);
  });
});

describe('CSV backup', () => {
  it('uses the long header and escapes commas, quotes, and formulas', () => {
    const { entries } = sample();
    entries.push({ ...entries[0]!, id: 'e3', note: '=1+1' });
    const csv = entriesToCsv(entries);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const lines = csv.slice(1).trim().split(/\r\n/);
    expect(lines[0]).toBe('date,time,food,servings,protein_g,note');
    expect(lines.some((line) => line.startsWith('2026-12-03,08:12,Bagel,1,11,'))).toBe(true);
    expect(csv).toContain('"say ""hi"", please"');
    expect(csv).toContain("'=1+1");
  });
});

describe('seed ids', () => {
  it('builds eleven foods', () => {
    expect(createSeedFoods(() => 'fixed')).toHaveLength(11);
  });
});
