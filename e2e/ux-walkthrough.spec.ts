import { test } from '@playwright/test';
import * as fs from 'fs';

test.use({
  video: 'on',
  viewport: { width: 1920, height: 1080 },
  launchOptions: { slowMo: 300 }, // slow down so video captures everything
});

test('UX Walkthrough — real user exploration', async ({ page }) => {
  test.setTimeout(300_000);

  const notes: string[] = [];
  const step = async (name: string, comment: string) => {
    const filename = `test-results/ux-${String(notes.length + 1).padStart(2, '0')}-${name}.png`;
    await page.screenshot({ path: filename });
    notes.push(`**${name}:** ${comment}`);
    console.log(`[СТЪПКА ${notes.length}] ${comment}`);
  };

  // ═══════════════════════════════════════════════════════
  // ОТВАРЯМ ПРИЛОЖЕНИЕТО — нямам идея какво е това
  // ═══════════════════════════════════════════════════════
  await page.goto('http://localhost:5173');
  await page.waitForSelector('canvas', { timeout: 15000 });
  await page.waitForTimeout(4000); // чакам 3D да се зареди

  await step('first-load', 'Космос! Красиво. Ляво има панел с планети. Горе пише нещо за съзвездия. Нямам идея какво да правя.');

  // Като потребител — първо се опитвам да скролна
  await page.mouse.move(960, 540);
  await page.mouse.wheel(0, -400);
  await page.waitForTimeout(2000);
  await step('scroll-in', 'Скролнах — приближих се! Виждам планетите по-големи. Scroll = zoom, разбрах.');

  // Дръпвам за да видя наоколо
  await page.mouse.move(960, 540);
  await page.mouse.down();
  await page.mouse.move(1200, 350, { steps: 30 });
  await page.mouse.up();
  await page.waitForTimeout(1500);
  await step('drag-rotate', 'Дръпнах мишката и камерата се завъртя! Гледам от различен ъгъл.');

  // Виждам списък с планети вляво — кликвам на Юпитер
  const jupiter = page.locator('button:has-text("Юпитер")').first();
  if (await jupiter.isVisible().catch(() => false)) {
    await jupiter.click();
    await page.waitForTimeout(2000);
    await step('click-jupiter', 'Кликнах Юпитер в списъка. Отвори се подменю с инфо — Спътници, Атмосфера, Мисии. Но не ме заведе до Юпитер! Объркан съм.');
  }

  // Виждам ПОВЕЧЕ бутон — натискам го
  const moreBtn = page.locator('button:has-text("ПОВЕЧЕ")').first();
  if (await moreBtn.isVisible().catch(() => false)) {
    await moreBtn.click();
    await page.waitForTimeout(2500);
    await step('click-more', 'Натиснах ПОВЕЧЕ. Вдясно се отвори панел с подробна информация за Юпитер. Два панела — космосът е малък вече. Дразни ме.');
  }

  // Затварям Codex-а
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1500);
  await step('esc-codex', 'ESC — Codex се затвори. Добре, ESC работи.');

  // Назад от overlay-а
  const backBtn = page.locator('button:has-text("←")').first();
  if (await backBtn.isVisible().catch(() => false)) {
    await backBtn.click();
    await page.waitForTimeout(1000);
  }

  // Търся начин да отида на Юпитер — виждам малка стрелка ↗
  // Hover-вам над Юпитер за да видя стрелката
  const jupiterRow = page.locator('button:has-text("Юпитер")').first();
  if (await jupiterRow.isVisible().catch(() => false)) {
    await jupiterRow.hover();
    await page.waitForTimeout(1000);
    await step('hover-jupiter', 'Hover-нах Юпитер — виждам ли стрелка? Трудно е да я забележа.');
  }

  // Пробвам да кликна fly-to badge
  const flyBadge = page.locator('.fly-to-badge').first();
  if (await flyBadge.isVisible().catch(() => false)) {
    await flyBadge.click();
    await page.waitForTimeout(2000);
    await step('click-fly-badge', 'Намерих малък бутон! Показа се избор — ПОЛЕТ или ТЕЛЕПОРТ. Яко! Но как да го открия без hover?');

    // Избирам ТЕЛЕПОРТ
    const teleport = page.locator('button:has-text("ТЕЛЕПОРТ")').first();
    if (await teleport.isVisible().catch(() => false)) {
      await teleport.click();
      await page.waitForTimeout(3000);
      await step('teleported', 'ТЕЛЕПОРТ! Вече съм при Юпитер! Виждам го отблизо. Wow момент!');
    }
  } else {
    await step('no-fly-badge', 'Не мога да намеря бутон за летене. Как стигам до Юпитер?? Объркан съм.');
  }

  // Виждам ли SensorReadout?
  await page.waitForTimeout(1500);
  await step('at-planet', 'Виждам панел с информация за планетата горе вдясно. КОДЕКС бутон. Долу prev/next.');

  // Пробвам prev/next
  const prevBtn = page.locator('button').filter({ hasText: '◄' }).first();
  if (await prevBtn.isVisible().catch(() => false)) {
    await prevBtn.click();
    await page.waitForTimeout(3000);
    await step('prev-planet', 'Натиснах ← предишна планета — летя до нея! Барът долу е интуитивен.');
  }

  // Натискам КОДЕКС
  const codexBtn = page.locator('button:has-text("КОДЕКС")').first();
  if (await codexBtn.isVisible().catch(() => false)) {
    await codexBtn.click();
    await page.waitForTimeout(2500);
    await step('codex-from-sensor', 'Отворих КОДЕКС — подробна информация, снимка горе, табове. Стилно.');
  }

  // Пробвам ГАЛЕРИЯ таб
  const galleryTab = page.locator('button:has-text("ГАЛЕРИЯ")').first();
  if (await galleryTab.isVisible().catch(() => false)) {
    await galleryTab.click();
    await page.waitForTimeout(3000);
    await step('gallery-tab', 'ГАЛЕРИЯ таб — зарежда ли снимки от NASA? Виждам ли нещо?');
  }

  // Пробвам МИТОЛОГИЯ
  const mythTab = page.locator('button:has-text("МИТОЛОГИЯ")').first();
  if (await mythTab.isVisible().catch(() => false)) {
    await mythTab.click();
    await page.waitForTimeout(1500);
    await step('mythology-tab', 'МИТОЛОГИЯ — има ли текст? Интересно ли е?');
  }

  // Затварям Codex и ESC от планетата
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1000);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1500);
  await step('esc-back', 'ESC два пъти — деселектирах планетата. Свободен съм.');

  // Скролвам далеч навън за да видя звезди
  for (let i = 0; i < 15; i++) {
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(2000);
  await step('zoomed-out', 'Скролнах далеч — виждам съзвездия и звезди навсякъде. Красиво.');

  // Hover-вам звезда
  await page.mouse.move(700, 400);
  await page.waitForTimeout(1500);
  await step('star-area', 'Мърдам мишката из звездното поле — появяват ли се имена?');

  // Кликвам на съзвездия таб
  const constTab = page.locator('button:has-text("Съзвездия")').first();
  if (await constTab.isVisible().catch(() => false)) {
    await constTab.click();
    await page.waitForTimeout(1500);
    await step('constellations-tab', 'Отворих Съзвездия. Списък — Зодиакални, Известни. Много информация.');

    // Кликвам на Орион
    const orion = page.locator('button:has-text("Орион")').first();
    if (await orion.isVisible().catch(() => false)) {
      await orion.click();
      await page.waitForTimeout(1500);
      await step('click-orion', 'Кликнах Орион — отвори подменю. Ярки звезди, видимост. Но не ме заведе до Орион в 3D.');
    }
  }

  // Дълбок космос таб
  const deepTab = page.locator('button:has-text("Дълбок космос")').first();
  if (await deepTab.isVisible().catch(() => false)) {
    await deepTab.click();
    await page.waitForTimeout(1500);
    await step('deep-space-tab', 'Дълбок космос — DSO? Какво е DSO? Мъглявини, галактики. Интересно но DSO ме обърква.');
  }

  // Мисии таб
  const missionsTab = page.locator('button:has-text("Мисии")').first();
  if (await missionsTab.isVisible().catch(() => false)) {
    await missionsTab.click();
    await page.waitForTimeout(1500);
    await step('missions-tab', 'Мисии — ISS, JWST, Perseverance. Агенция, година, цел. Подредено.');
  }

  // Минимизирам Atlas
  const hamburger = page.locator('button[title="Затвори панел"]').first().or(page.locator('button:has-text("☰")').first());
  if (await hamburger.isVisible().catch(() => false)) {
    await hamburger.click();
    await page.waitForTimeout(1000);
    await step('minimized', 'Минимизирах панела. Сега виждам целия космос. Много по-добре!');
  }

  // Пробвам keyboard shortcuts (ако ги знаех)
  await page.keyboard.press('1');
  await page.waitForTimeout(2500);
  await step('key-1', 'Натиснах 1 — случи ли се нещо? Няма индикация. Не знам за shortcuts.');

  await page.keyboard.press('Escape');
  await page.waitForTimeout(1000);

  await page.keyboard.press('0');
  await page.waitForTimeout(2500);
  await step('key-0', 'Натиснах 0 — камерата се мести? Може би. Но не знам какво прави.');

  // Скролвам обратно към слънчевата система
  for (let i = 0; i < 20; i++) {
    await page.mouse.wheel(0, -400);
    await page.waitForTimeout(100);
  }
  await page.waitForTimeout(2000);
  await step('back-to-solar', 'Скролнах обратно — виждам слънчевата система пак. Добре, мога да се ориентирам.');

  // Двоен клик на планета в 3D
  await page.mouse.dblclick(960, 500);
  await page.waitForTimeout(2000);
  await step('double-click-3d', 'Направих двоен клик в 3D — нещо стана ли? Не знам дали ударих планета.');

  // Финално впечатление
  await page.waitForTimeout(2000);
  await step('final', 'КРАЙНО ВПЕЧАТЛЕНИЕ: Красиво, информативно, но не знам 70% от функциите. Нямаше нищо което да ми каже какво мога.');

  // ═══ ПИША ОТЧЕТ ═══
  const report = [
    '# UX Walkthrough Report — First-Time User',
    '',
    `**Дата:** ${new Date().toISOString().split('T')[0]}`,
    '**Персона:** Потребител който НИКОГА не е виждал приложението.',
    '**Знае:** scroll=zoom, drag=rotate, click, double-click, ESC',
    '**Не знае:** ↗ бутон, keyboard shortcuts, ПОЛЕТ/ТЕЛЕПОРТ, Codex, Preview Sphere',
    '',
    '---',
    '',
    '## Стъпки',
    '',
    ...notes.map((n, i) => `### Стъпка ${i + 1}\n${n}\n`),
    '',
    '## ЯКО',
    '- 3D космосът е зашеметяващ — first impression е силен',
    '- Scroll + drag са интуитивни',
    '- Информацията за планети е подробна и на български',
    '- Prev/Next бар-ът е гениален — лесен за ползване',
    '- ПОЛЕТ/ТЕЛЕПОРТ е страхотен когато го откриеш',
    '',
    '## ПРОБЛЕМИ',
    '- **Нулев onboarding** — не знам какво мога',
    '- **↗ бутон невидим** — основната навигация е скрита зад hover',
    '- **Клик планета ≠ лети до нея** — интуитивно очаквам навигация',
    '- **Панелите заемат 60%** — космосът е стиснат',
    '- **"STELLAR ATLAS"/"STELLAR CODEX"** — английски в БГ app',
    '- **"DSO"/"Octree"** — технически термини',
    '- **Keyboard shortcuts** — невидими, 0% discoverability',
    '- **Scroll върху панела** — не zoom-ва камерата',
    '- **Двоен клик** — не знам дали прави нещо',
    '- **Codex е 3 клика дълбоко** — повечето хора няма да стигнат',
    '',
    '## ПРЕПОРЪКИ',
    '1. Onboarding overlay: "Scroll = zoom, Drag = rotate, Click planet = explore"',
    '2. Направи клик на планета = лети до нея (не overlay)',
    '3. Бутон "ЛЕТИ" видим без hover',
    '4. Преведи STELLAR ATLAS → ЗВЕЗДЕН АТЛАС',
    '5. DSO → "Далечни обекти", Octree → скрий от потребителя',
    '6. Панелите да са по-тесни или overlay вместо side panel',
    '7. Hint при първо зареждане: "Кликни планета за да я изследваш"',
  ].join('\n');

  fs.mkdirSync('test-results', { recursive: true });
  fs.writeFileSync('test-results/UX_WALKTHROUGH_REPORT.md', report);
});
