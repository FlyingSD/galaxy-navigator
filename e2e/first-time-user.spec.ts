import { test, expect } from '@playwright/test';
import path from 'path';

test('First-time user exploration', async ({ page }) => {
  // Navigate to app
  await page.goto('http://localhost:5173');

  // Wait for Three.js canvas to render
  await page.waitForSelector('canvas', { timeout: 15000 });
  await page.waitForTimeout(3000); // let scene render

  // Screenshot 01: What does a new user see on first load?
  await page.screenshot({ path: 'test-results/01-first-load.png', fullPage: false });

  // Check if STELLAR ATLAS panel is visible
  const atlas = page.locator('text=STELLAR ATLAS');
  const atlasVisible = await atlas.isVisible();
  await page.screenshot({ path: 'test-results/02-atlas-visible.png', fullPage: false });

  // Try clicking a planet name — Юпитер
  const jupiter = page.locator('text=Юпитер').first();
  if (await jupiter.isVisible()) {
    await jupiter.click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: 'test-results/03-clicked-jupiter.png', fullPage: false });
  } else {
    await page.screenshot({ path: 'test-results/03-no-jupiter.png', fullPage: false });
  }

  // Can I find the fly-to / navigation button (↗)?
  const flyBtn = page.locator('text=↗').first();
  if (await flyBtn.isVisible()) {
    await flyBtn.click();
    await page.waitForTimeout(1000);
    await page.screenshot({ path: 'test-results/04-navigation-selector.png', fullPage: false });

    // Try ТЕЛЕПОРТ
    const teleport = page.locator('text=ТЕЛЕПОРТ').first();
    if (await teleport.isVisible()) {
      await teleport.click();
      await page.waitForTimeout(3000);
      await page.screenshot({ path: 'test-results/05-after-teleport.png', fullPage: false });
    } else {
      await page.screenshot({ path: 'test-results/05-no-teleport.png', fullPage: false });
    }
  } else {
    await page.screenshot({ path: 'test-results/04-no-fly-button.png', fullPage: false });
  }

  // What does the planet view / context bar look like?
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'test-results/06-planet-view.png', fullPage: false });

  // Try clicking КОДЕКС
  const codex = page.locator('text=КОДЕКС').first();
  if (await codex.isVisible()) {
    await codex.click();
    await page.waitForTimeout(2000);
    await page.screenshot({ path: 'test-results/07-codex-open.png', fullPage: false });
  } else {
    await page.screenshot({ path: 'test-results/07-no-codex.png', fullPage: false });
  }

  // Press ESC to go back / close panels
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'test-results/08-after-esc.png', fullPage: false });

  // Press keyboard shortcut 3 (Earth / Земя)
  await page.keyboard.press('3');
  await page.waitForTimeout(2000);
  await page.screenshot({ path: 'test-results/09-earth-shortcut.png', fullPage: false });

  // Scroll to zoom in
  await page.mouse.move(960, 540);
  await page.mouse.wheel(0, -500);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/10-after-scroll-zoom.png', fullPage: false });

  // Drag to rotate
  await page.mouse.move(960, 540);
  await page.mouse.down();
  await page.mouse.move(1100, 580, { steps: 20 });
  await page.mouse.up();
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'test-results/11-after-drag-rotate.png', fullPage: false });

  // Try clicking on the canvas (click a planet directly)
  await page.mouse.click(960, 400);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/12-canvas-click.png', fullPage: false });

  // Try clicking the Sun/Слънце
  const sun = page.locator('text=Слънце').first();
  if (await sun.isVisible()) {
    await sun.click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: 'test-results/13-clicked-sun.png', fullPage: false });
  }

  // Final state
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'test-results/14-final.png', fullPage: false });

  // Test always passes — this is an exploration script
  expect(true).toBe(true);
});
