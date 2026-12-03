import { expect, test } from '@playwright/test';
import { buildBackup } from '../src/domain/backup.ts';
import { addDays, dateKeyFromDate } from '../src/domain/dates.ts';
import { entryFromCustom, entryFromFood } from '../src/domain/entries.ts';
import { createSeedFoods, defaultSettings } from '../src/domain/seed.ts';
import type { LogEntry } from '../src/domain/types.ts';

test('capture phone screens', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('./');
  await expect(page.getByTestId('progress-grams')).toHaveText('0');

  const foods = createSeedFoods();
  const byName = new Map(foods.map((food) => [food.name, food]));
  const today = dateKeyFromDate(new Date());
  const pattern = [
    120, 180, 90, 160, 40, 200, 150, 0, 175, 100, 168, 80, 190, 140, 60, 157.5, 110, 30, 185, 95, 170, 70, 145, 0,
    165, 125, 88, 155, 50,
  ];
  const entries: LogEntry[] = [];
  pattern.forEach((grams, index) => {
    if (grams <= 0) return;
    const day = addDays(today, -(index + 1));
    const noon = new Date();
    noon.setHours(12, 0, 0, 0);
    entries.push(entryFromCustom('Meal', grams, '', day, noon));
  });
  const stamp = (hours: number, minutes: number) => {
    const date = new Date();
    date.setHours(hours, minutes, 0, 0);
    return date;
  };
  entries.push(
    entryFromFood(byName.get('Bagel')!, 1, '', today, stamp(7, 40)),
    entryFromFood(byName.get('Egg')!, 2, '', today, stamp(7, 42)),
    entryFromFood(byName.get('Yogurt')!, 1, '', today, stamp(9, 5)),
    entryFromFood(byName.get('Chicken breast')!, 1, '', today, stamp(12, 30)),
    entryFromFood(byName.get('Protein powder')!, 1, 'after lunch', today, stamp(13, 10)),
  );
  const jerky = foods.find((food) => food.name === 'Beef jerky');
  if (jerky) jerky.active = false;
  const backup = buildBackup(defaultSettings(), foods, entries, new Date());

  await page.getByRole('button', { name: 'Settings' }).click();
  await page.locator('#import-file').setInputFiles({
    name: 'protein-log.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await page.getByRole('button', { name: 'Replace' }).click();
  await expect(page.getByTestId('progress-grams')).toHaveText('86.5');
  await expect(page.getByRole('status')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: 'test-results/screenshots/today.png', fullPage: false });

  await page.getByRole('button', { name: 'Trends' }).click();
  await page.getByRole('tab', { name: '30 days' }).click();
  await page.waitForTimeout(200);
  await page.screenshot({ path: 'test-results/screenshots/trends.png', fullPage: false });

  await page.getByRole('button', { name: 'Foods' }).click();
  await page.waitForTimeout(200);
  await page.screenshot({ path: 'test-results/screenshots/foods.png', fullPage: false });
});
