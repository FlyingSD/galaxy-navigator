import { test, expect } from '@playwright/test';

// T1: First Load — app starts without crash
test('T1: App loads without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');
  // Wait for Three.js canvas to render
  await page.waitForSelector('canvas', { timeout: 10_000 });

  // No console errors
  expect(errors).toEqual([]);
});

test('T1: Canvas is visible', async ({ page }) => {
  await page.goto('/');
  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible({ timeout: 10_000 });
});

test('T1: MainHUD (Atlas) is visible', async ({ page }) => {
  await page.goto('/');
  await page.waitForSelector('canvas', { timeout: 10_000 });

  // Atlas panel should be open with "STELLAR ATLAS" title
  const atlas = page.locator('text=STELLAR ATLAS');
  await expect(atlas).toBeVisible({ timeout: 5_000 });
});

test('T1: Solar System category is pre-selected', async ({ page }) => {
  await page.goto('/');
  await page.waitForSelector('canvas', { timeout: 10_000 });

  // "Слънце" should be visible (first item in Solar System category)
  const sun = page.locator('text=Слънце').first();
  await expect(sun).toBeVisible({ timeout: 5_000 });
});

test('T1: Dev toggles visible', async ({ page }) => {
  await page.goto('/');
  await page.waitForSelector('canvas', { timeout: 10_000 });

  const constellationToggle = page.locator('text=Съзвездия ВКЛ').or(page.locator('text=Съзвездия ИЗКЛ'));
  await expect(constellationToggle).toBeVisible({ timeout: 5_000 });
});
