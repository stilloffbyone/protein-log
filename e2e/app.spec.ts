import { expect, test, type Page } from '@playwright/test';
import { buildBackup } from '../src/domain/backup.ts';
import { defaultSettings } from '../src/domain/seed.ts';

async function addBagel(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Add 1 serving of Bagel, 11 grams', exact: true }).click();
}

test('loads, logs a serving, and keeps it after reload', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (request) => {
    const host = new URL(request.url()).hostname;
    if (host !== '127.0.0.1' && host !== 'localhost') external.push(request.url());
  });
  await page.goto('./');
  await expect(page.getByTestId('progress-grams')).toHaveText('0');
  await expect(page.getByTestId('goal-chip')).toContainText('157.5');
  await expect(page.locator('.banner')).toHaveCount(0);
  await addBagel(page);
  await expect(page.getByTestId('progress-grams')).toHaveText('11');
  await expect(page.getByTestId('progress-status')).toHaveText('146.5 g left');
  await expect(page.getByTestId('log')).toContainText('Bagel');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('log')).toHaveCount(0);
  await addBagel(page);
  await expect(page.getByTestId('progress-grams')).toHaveText('11');
  await page.reload();
  await expect(page.getByTestId('progress-grams')).toHaveText('11');
  await expect(page.getByTestId('log')).toContainText('Bagel');
  expect(external).toEqual([]);
});

test('accepts a fractional serving and can edit or delete it', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Other amounts for Chicken breast', exact: true }).click();
  await page.getByRole('button', { name: '0.5', exact: true }).click();
  await page.getByRole('button', { name: 'Add 12.5 g' }).click();
  await expect(page.getByTestId('progress-grams')).toHaveText('12.5');
  await page.getByRole('button', { name: /Edit Chicken breast/ }).click();
  await page.getByRole('button', { name: '2', exact: true }).click();
  await page.getByRole('button', { name: 'Save entry' }).click();
  await expect(page.getByTestId('progress-grams')).toHaveText('50');
  await page.getByRole('button', { name: /Delete Chicken breast/ }).click();
  await expect(page.getByTestId('progress-grams')).toHaveText('0');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('progress-grams')).toHaveText('50');
});

test('logs custom grams, turns the ring green, and moves between days', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Custom grams' }).click();
  await page.getByLabel('Name').fill('Leftovers');
  await page.getByLabel('Protein grams').fill('200');
  await page.getByRole('button', { name: 'Add 200 g' }).click();
  await expect(page.getByTestId('screen-today')).toHaveClass(/is-met/);
  await expect(page.getByTestId('progress-status')).toContainText('over');
  await page.getByRole('button', { name: 'Previous day' }).click();
  await expect(page.getByTestId('progress-grams')).toHaveText('0');
  await addBagel(page);
  await expect(page.getByTestId('progress-grams')).toHaveText('11');
  await page.getByRole('button', { name: 'Next day' }).click();
  await expect(page.getByTestId('progress-grams')).toHaveText('200');
});

test('hides a deactivated food and saves a new target', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Foods' }).click();
  await page.getByRole('switch', { name: 'Bagel active' }).click();
  await page.getByRole('button', { name: 'Today', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Add 1 serving of Bagel, 11 grams', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByTestId('backup-status')).toHaveText('No backup yet');
  await page.getByLabel('Body weight').fill('200');
  await expect(page.locator('#main')).toHaveAttribute('data-saved-target', '180');
  await expect(page.getByTestId('daily-target')).toContainText('180');
  await page.reload();
  await expect(page.getByTestId('daily-target')).toContainText('180');
});

test('exports CSV and JSON, then restores a backup after confirmation', async ({ page }) => {
  await page.goto('./');
  await addBagel(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  const [csv] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export CSV' }).click(),
  ]);
  const csvText = (await (await fetchFile(csv)).text()).replace(/^\uFEFF/, '');
  expect(csvText.split(/\r?\n/)[0]).toBe('date,time,food,servings,protein_g,note');
  expect(csvText).toContain('Bagel');
  await expect(page.getByTestId('backup-status')).toHaveText('Last backup today');

  const backup = buildBackup(
    { ...defaultSettings(), target_weight_lb: 160, protein_ratio: 1 },
    [
      {
        id: 'oats',
        name: 'Test oats',
        serving_label: '1 cup',
        protein_per_serving: 12,
        active: true,
        sort_order: 0,
      },
    ],
    [],
    new Date(),
  );
  await page.locator('#import-file').setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await expect(page.getByRole('heading', { name: 'Replace everything on this device?' })).toBeVisible();
  await page.getByRole('button', { name: 'Replace' }).click();
  await expect(page.getByRole('button', { name: 'Add 1 serving of Test oats, 12 grams', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add 1 serving of Bagel, 11 grams', exact: true })).toHaveCount(0);

  await page.getByRole('button', { name: 'Settings' }).click();
  await page.locator('#import-file').setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{'),
  });
  await expect(page.getByRole('status')).toContainText('not valid JSON');
});

test('installs as a PWA and still logs after going offline', async ({ page, context }) => {
  await page.goto('./');
  const html = await (await page.request.get('./')).text();
  expect(html).toContain('./assets/');
  expect(html).not.toMatch(/src="\/assets\//);
  const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(manifestHref).toBeTruthy();
  const manifestUrl = new URL(manifestHref!, page.url());
  const manifestResponse = await page.request.get(manifestUrl.href);
  expect(manifestResponse.ok()).toBeTruthy();
  const manifest = (await manifestResponse.json()) as {
    name: string;
    short_name: string;
    display: string;
    start_url: string;
    icons: { src: string; sizes: string; purpose: string }[];
  };
  expect(manifest.name).toBe('Protein Log');
  expect(manifest.short_name).toBe('Protein');
  expect(manifest.display).toBe('standalone');
  expect(manifest.start_url.startsWith('http')).toBe(false);
  expect(manifest.start_url.startsWith('/protein')).toBe(false);
  const sizes = manifest.icons.map((icon) => icon.sizes);
  expect(sizes).toContain('192x192');
  expect(sizes).toContain('512x512');
  for (const icon of manifest.icons) {
    const iconUrl = new URL(icon.src, manifestUrl);
    const response = await page.request.get(iconUrl.href);
    expect(response.ok()).toBeTruthy();
    const body = await response.body();
    expect(body.readUInt32BE(16)).toBe(Number(icon.sizes.split('x')[0]));
  }
  const workerSource = await (await page.request.get(new URL('./sw.js', page.url()).href)).text();
  expect(workerSource).toContain("addEventListener('fetch'");
  expect(workerSource).toContain('./index.html');

  await addBagel(page);
  await page.waitForFunction(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    return registration?.active?.state === 'activated';
  });
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await expect(page.getByTestId('progress-grams')).toHaveText('11');
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('progress-grams')).toHaveText('11');
  await page.getByRole('button', { name: 'Add 1 serving of Egg, 6 grams', exact: true }).click();
  await expect(page.getByTestId('progress-grams')).toHaveText('17');
  await page.reload();
  await expect(page.getByTestId('progress-grams')).toHaveText('17');
  await expect(page.getByTestId('log')).toContainText('Egg');
});

test('shows a 7-day average on the trends chart', async ({ page }) => {
  await page.goto('./');
  await addBagel(page);
  await page.getByRole('button', { name: 'Trends' }).click();
  await expect(page.getByTestId('week-average')).toHaveText('2');
  await expect(page.getByTestId('days-at-target')).toContainText('0/7');
  await expect(page.getByTestId('trend-readout')).toContainText('11 g');
  await page.getByRole('tab', { name: '30 days' }).click();
  await expect(page.getByTestId('days-at-target')).toContainText('0/30');
});

async function fetchFile(download: { path: () => Promise<string | null> }): Promise<{ text: () => Promise<string> }> {
  const filePath = await download.path();
  if (!filePath) throw new Error('missing download');
  const { readFile } = await import('node:fs/promises');
  const text = await readFile(filePath, 'utf8');
  return { text: async () => text };
}
