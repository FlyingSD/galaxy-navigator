# Dead Code — за проверка

Премахнат при build fix (2026-03-28). Може да е нужен по-късно.

## 1. `_buildSolarItems()` — MinimapPanel.tsx

**Какво правеше:** Строеше списък навигационни елементи за Solar System зоната на Minimap — Слънце, 8 планети (с flyTo), астероидни пояси, МКС, JWST.

**Защо е махнат:** Функцията не се извикваше никъде. TypeScript strict я хващаше като грешка.

**Кога ще трябва:** Когато Minimap zone навигацията бъде свързана — клик на зона в Globe-а показва списък обекти и позволява полет до тях.

**Как да възстановиш:** git show 24f6640:src/components/MinimapPanel.tsx — редове 41-84.

## 2. `STAR_SYSTEMS` import — DetailPanel.tsx

**Какво беше:** `import { HR_TO_SYSTEM, STAR_SYSTEMS } from '../../data/starSystems'` — STAR_SYSTEMS е масив от 21 curated star системи с български описания.

**Защо е махнат:** Импортнат но не ползван в компонента. `HR_TO_SYSTEM` остава (ползва се).

**Кога ще трябва:** Ако DetailPanel/Codex покаже списък на всички star systems или търсене в тях.

**Как да възстановиш:** Добави `STAR_SYSTEMS` обратно в import-а: `import { HR_TO_SYSTEM, STAR_SYSTEMS } from '../../data/starSystems'`

---

# Error Handling — за оправяне при свързване на live API-та

Тези три проблема стават критични когато app-ът тегли данни в runtime (NASA, Wikipedia, Gaia).

## 3. nasaService — мълчалив null при грешка

**Файл:** src/services/nasaService.ts:26-43

**Проблем:** `fetchSafe()` връща `null` при timeout, 404, parse error — без лог, без fallback UI. Потребителят вижда празни полета без обяснение.

**Fix:** Логвай грешката, върни обект `{ error: string }` вместо `null` за да може UI-ът да покаже "Данните не са налични".

## 4. exoplanetLoader — без res.ok проверка

**Файл:** src/data/exoplanetLoader.ts:106

**Проблем:** `fetch('/data/exoplanets.json')` без `res.ok` check. Ако файлът е 404, `res.json()` ще parse-не HTML като JSON и ще крашне.

**Fix:** Добави `if (!res.ok) throw new Error(...)` преди `res.json()`.

## 5. wikiService — MyMemory quota спира тихо

**Файл:** src/services/wikiService.ts:536-544

**Проблем:** Безплатният превод (5000 знака/ден) свършва и текстът остава на английски без предупреждение. Потребителят вижда смесица BG/EN.

**Fix:** При quota exhaustion — покажи индикатор "Преводът е временно недостъпен" и cache-ни оригиналния EN текст.
