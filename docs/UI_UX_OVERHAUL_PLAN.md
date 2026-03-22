# UI/UX Overhaul — Компонентен план за Stitch

## Context

3D space explorer с 4 сцени (Galaxy, StarDetail, ConstellationDetail, SpacecraftDetail), 5000+ обекта, процедурни шейдъри (плазмено Слънце, Gas Giant storms, Great Red Spot vortex, procedural rings), Bloom post-processing, camera state machine (idle→aligning→pausing→flying→follow), и connector scanbeam анимации.

**Проблем**: 21 UX проблема, 18 неинтегрирани компонента, объркващ multi-panel layout. Потребителят не знае какво да натиска.

**Цел**: Холографски sci-fi UI — неонови ръбове, gradient panels без твърди граници, glow text вместо бутони. Всяко взаимодействие има посока, цвят и цел.

**Дизайн философия**: Панелите са проекции от светлина. Неоновият ръб е източникът — светлината избледнява навътре. Цветът е категорията. Gradient от ярко→прозрачно вместо solid backgrounds.

---

## СЦЕНИ И КАКВО ТРЯБВА ВСЯКА

### Сцена 1: GALAXY (основна)
**Какво се вижда в 3D**: Слънце (процедурна плазма + lens flare), 8 планети с orbit rings, asteroid/Kuiper belts (InstancedMesh), 120K звезди (Points shader с diffraction spikes), constellation lines (sky-sphere r=450K), Milky Way backdrop
**UI отгоре**: Compass + Breadcrumb + ESC indicator
**UI отляво**: Навигатор (4 категории)
**UI отдясно**: Кодекс (при select)
**UI floating**: SensorReadout (при 3D click), StarTooltip (при hover звезда), Star InfoCard (при click звезда с connector scanbeam)
**UI отдолу**: PlanetContextBar (при orbit), Scale indicator
**Взаимодействия**: Drag=rotate, Scroll=fly, Click planet=orbit, Click star=pin+info, Double-click star=warp to star detail, WASD=free flight, Q/E=roll

### Сцена 2: STAR DETAIL (звездна система)
**Как стигаш**: Double-click звезда → flyToTarget → scene swap (warp ефект: scale(3)+blur(12px) за 800ms)
**Какво се вижда в 3D**: Host star (процедурна плазма), exoplanets (процедурни rocky/gas шейдъри с Sudarsky класове), companion stars, orbit paths, system labels
**UI отляво**: Навигатор трябва да показва ПЛАНЕТИТЕ на тази система (не слънчевата), звездни параметри
**UI отдясно**: Кодекс с данни за системата — discovery method, spectral type, temperature, mass, exoplanet properties, habitable zone
**UI отдолу**: Бутон "← Слънчева система" (swapToGalaxy)
**Взаимодействия**: Click exoplanet=orbit, ESC=deselect→back to galaxy, star-to-star hop (double-click друга звезда)

### Сцена 3: CONSTELLATION DETAIL (2D sky map)
**Как стигаш**: Click constellation name/label → swapToConstellation → camera at z=80 looking down
**Какво се вижда в 3D**: 2D projected stars (glow sprites + cores), constellation lines (#4477aa), background dots, dark sphere
**UI отляво**: Навигатор трябва да показва ЗВЕЗДИТЕ в това съзвездие (clickable → fly to star)
**UI отдясно**: Кодекс с mythology (10+ култури!), observation tips, notable DSOs within
**UI отдолу**: Бутон "← Към Млечния път"
**Взаимодействия**: Click star=info, ESC=back to galaxy. Камерата е ЗАКЛЮЧЕНА (no drag/scroll)

### Сцена 4: SPACECRAFT DETAIL (3D model viewer)
**Как стигаш**: Click spacecraft в Navigator → swapToSpacecraft → OrbitControls
**Какво се вижда в 3D**: GLB модел (auto-scaled, auto-centered), ambient+directional lights, Milky Way skybox, auto-rotate
**UI отляво**: Навигатор трябва да показва SPECS на мисията (launch date, status, orbit, crew)
**UI отдясно**: Кодекс с mission history, NASA enrichment, gallery
**UI отдолу**: Бутон "← Слънчева система"
**Взаимодействия**: Drag=orbit model, Scroll=zoom, ESC=back to galaxy

---

## ЦВЕТОВЕ И КОНТРАСТ

### Проблем: прекалено бледи цветове?
3D сцената е **ярка** — Слънцето е #FDB813 с 1.5x HDR boost за Bloom, звездите имат 2x saturation boost, gas giants имат animated storms. UI-ят трябва да **държи** до тази яркост.

### Решение: Контрастна матрица

| Елемент | Текущо | Ново | WCAG |
|---------|--------|------|------|
| Accent text (category) | rgba(62,218,224,0.9) | **#3edae0 (100%)** — пълна наситеност | 7.2:1 на #0a0e16 ✓ AA |
| Body text | rgba(255,255,255,0.55) | **rgba(255,255,255,0.7)** — по-ярко | 5.8:1 ✓ AA |
| Muted labels | rgba(255,255,255,0.25) | **rgba(255,255,255,0.38)** — видимо | 3.1:1 ≈ AA large |
| Data values (mono) | #f0f0f5 | **#ffffff** — чисто бяло | 14:1 ✓ AAA |
| Neon glow | 8px blur, 40% | **12px blur, 60%** — по-видим | — |
| Section headers | #555 (ПРОБЛЕМ #20!) | **rgba(255,255,255,0.45)** | 3.5:1 ✓ AA large |
| Fly button glow | text-shadow 0.3 | **text-shadow 0 0 12px accent, 0.8** | — |

### Category Colors — засилени с glow
- **Cyan**: #3edae0 + glow rgba(62,218,224,0.4) — ЯРЪК, не блед
- **Amber**: #e8a840 + glow rgba(232,168,64,0.4) — топъл, слънчев
- **Red**: #e06055 + glow rgba(224,96,85,0.4) — nebula red, не pink
- **Green**: #4ade80 + glow rgba(74,222,128,0.4) — life support, не mint

Всеки accent color ТРЯБВА да има **glow shadow** — без glow цветовете изглеждат "плоски" на тъмен фон. Glow-ът е това което ги прави "неонови".

---

## КОМПОНЕНТИ ЗА STITCH (20 елемента)

### ГРУПА А: НАВИГАТОР (ляв панел, 5 компонента)

#### А1: Neon Edge Beacon
**Какво**: 2px вертикална неонова линия по левия ръб — показва "тук е панел"
**Защо**: Минимизираният панел трябва да е видим но не натрапчив
**Поведение**: Пулсира бавно. Hover→4px, по-ярка. Click→панелът slide-ва навътре. Цветът прелива при смяна на категория (1.2s transition)
**4 цвята**: cyan, amber, red, green — всеки с 12px glow bleeding навътре

**Stitch prompt**:
```
Design a COMPONENT, not a full screen. Canvas size: 240px wide × 700px tall. Background: solid #040810 (very dark navy-black).

LEFT EDGE — NEON BEACON LINE:
Show a vertical glowing line flush against the left edge of the canvas, running from top to bottom. The line itself is 2px wide, color #3edae0 (cyan). To the RIGHT of the line, there is a soft horizontal light bleed — a gradient that starts at rgba(62,218,224,0.25) immediately next to the line and fades to fully transparent over 14px distance. This is NOT a CSS blur — it is a painted gradient glow, like neon tube light reflecting on a dark wall.

Show 4 ROWS of this line, each 140px tall, separated by 30px gaps:
Row 1: IDLE STATE — the line is 2px, glow at 25% opacity, slightly pulsing (show it at medium brightness)
Row 2: HOVER STATE — the line widens to 4px, glow at 40% opacity and extends to 20px, noticeably brighter
Row 3: ACTIVE STATE — the line is 3px, glow at 50% opacity extends to 24px. To the right of the glow, show the EDGE of a dark panel (rgba(8,12,20,0.85) background) starting to emerge, as if sliding in from behind the neon line.
Row 4: Show the SAME idle state but in 4 colors side by side (each 50px wide): cyan #3edae0, amber #e8a840, red #e06055, green #4ade80 — each with their own colored glow.

CRITICAL: The glow must look like REAL NEON LIGHT — vivid, saturated, warm/cool depending on color. NOT a faint outline. Think of a neon sign in a dark room — the light bleeds onto nearby surfaces.

Label each row with tiny 8px gray text: "IDLE", "HOVER", "ACTIVE", "COLORS".
No rounded rectangles. No borders. No boxes. Just light on darkness.
```

---

#### А2: Icon Rail (минимизиран навигатор)
**Какво**: 32px колона с ☉ ⟡ ✦ △ икони до неоновия ръб
**Защо**: В минимизирано състояние потребителят вижда иконите и може да смени категория или да разшири
**Поведение**: Активната икона е ЗАПЪЛНЕНА с glow halo. Hover→tooltip. Click→expand panel

**Stitch prompt**:
```
Design a COMPONENT, not a full screen. Canvas size: 120px wide × 520px tall. Background: solid #040810.

STRUCTURE from left to right:
1. LEFT EDGE (0-2px): Vertical 2px neon line, color #3edae0, with 10px gradient glow bleeding rightward
2. ICON COLUMN (12px-44px from left): 4 circular icon areas stacked vertically, each 32px diameter, with 16px vertical gap between them, starting 40px from top

ICON 1 (top, ACTIVE): A circle, 32px. Inside: "☉" (sun symbol) in 16px bold, color #3edae0. The circle has a FILLED background: radial gradient from rgba(62,218,224,0.15) center to transparent edge. Around the circle: 8px glow halo in rgba(62,218,224,0.3). This icon looks ACTIVE and LIT UP.

ICON 2: A circle, 32px. Inside: "⟡" in 16px, color rgba(255,255,255,0.25). NO fill, NO glow. Just a dim outline icon. To the RIGHT of this icon (56px from left), show a TOOLTIP: small glassmorphic rectangle (100px×28px), background rgba(10,14,22,0.85) with backdrop-blur, 1px border rgba(255,255,255,0.08), containing text "Съзвездия" in 10px font, color rgba(255,255,255,0.6). A tiny 4px triangle pointer on the left edge of the tooltip pointing toward the icon.

ICON 3: "✦" in 16px, color rgba(255,255,255,0.25). Dim, no fill.
ICON 4: "△" in 16px, color rgba(255,255,255,0.25). Dim, no fill.

Below the 4 icons (after 40px gap), show a SECOND STATE of the column where ICON 2 (⟡) is ACTIVE instead — filled amber #e8a840 with amber glow halo, and the neon edge line is also amber. Icon 1 (☉) is now dim 25% white. This shows category switching.

CRITICAL: These must feel like COCKPIT INSTRUMENT BUTTONS — clean, purposeful, glowing when active. NOT web navigation icons with rounded rectangle backgrounds.
```

---

#### А3: Navigator Full Panel
**Какво**: 320px панел — search + item list + ЛЕТИ бутони
**Защо**: Единственото място за browse+fly. Обединява бившия Atlas + POIPanel
**Форма**: Clip-path с 45° скосени top-right и bottom-right ъгли. Background gradient 85%→0% (виждаш звезди през десния край). Neon edge вляво.
**Съдържание**: Header "НАВИГАТОР" → Search (тънка линия→expand input) → Sections с items → ЛЕТИ slide-in бутони
**Адаптивно по сцена**: В Galaxy показва планети/звезди/мъглявини. В StarDetail показва exoplanets на системата. В ConstellationDetail показва звездите на съзвездието. В SpacecraftDetail показва specs на мисията.

**Stitch prompt**:
```
Design a COMPONENT, not a full screen. Canvas size: 440px wide × 780px tall. Background: deep space — solid #040810 with 15 tiny white dots (1px each) scattered randomly in the RIGHT half to simulate stars visible through the panel's transparent edge.

THE PANEL occupies the LEFT side of the canvas, from x=0 to approximately x=340.

SHAPE: The panel is NOT a rectangle. It has a CSS clip-path polygon shape:
- Top-left corner: square (0,0)
- Top-right corner: DIAGONALLY CUT at 45 degrees — the top edge ends at x=320 but the right edge starts at y=40, creating a 40px diagonal slash
- Bottom-right corner: SAME diagonal cut — right edge ends at y=720, bottom edge starts at x=320, creating another 40px diagonal
- Bottom-left corner: square (0, 760)
This creates a panel shaped like a SHIELD or AIRCRAFT WING CROSS-SECTION — angular, not boxy.

BACKGROUND: Horizontal gradient from LEFT to RIGHT:
- At x=0 (left edge): rgba(8, 12, 20, 0.88) — nearly opaque dark navy
- At x=170 (middle): rgba(8, 12, 20, 0.50) — semi-transparent
- At x=320 (right edge): rgba(8, 12, 20, 0.05) — nearly fully transparent (stars show through)
Apply backdrop-filter: blur(24px) to the LEFT 60% of the panel only.

LEFT EDGE NEON: A 3px vertical line at x=0, full height, color #3edae0 (vivid cyan). To its right: gradient glow from rgba(62,218,224,0.35) fading to transparent over 22px. The glow is painted, not blurred.

CONTENT (all positioned relative to panel, with 20px left padding from the neon line):

1. HEADER (y=16): Text "НАВИГАТОР" — font: Outfit, 11px, weight 700, letter-spacing 0.1em, uppercase, color rgba(255,255,255,0.55). Right-aligned at x=300: minimize button "—" in 14px, color rgba(255,255,255,0.3).

2. CATEGORY TABS (y=52): 4 equal-width cells across 290px:
   Cell 1 (ACTIVE): "☉" icon 16px above, "СИСТЕМА" text 8px below. Color: #3edae0. Background: radial gradient from rgba(62,218,224,0.08) center to transparent. 1px border rgba(62,218,224,0.2). Subtle glow.
   Cell 2: "⟡" + "СЪЗВЕЗДИЯ". Color: rgba(255,255,255,0.28). No background.
   Cell 3: "✦" + "КОСМОС". Color: rgba(255,255,255,0.28). No background.
   Cell 4: "△" + "МИСИИ". Color: rgba(255,255,255,0.28). No background.

3. SEARCH (y=108): A thin 1px horizontal line spanning 280px, color rgba(255,255,255,0.12). Left end: magnifying glass "⌕" icon in rgba(255,255,255,0.2). Ghost text "Търси обект..." at left in 11px rgba(255,255,255,0.18).

4. SECTION HEADER (y=140): "ПЛАНЕТИ" in 9px, font JetBrains Mono, weight 700, letter-spacing 0.12em, uppercase, color rgba(255,255,255,0.30). To the right of the text: a thin gradient line from rgba(62,218,224,0.08) fading to transparent, extending to x=300.

5. ITEM ROWS (starting y=165, each row 44px tall including 2px gap):

   ROW 1 — Mercury: Left: 6px circle filled with radial-gradient(#c8c0b0, #8a8070). Text: "Меркурий" 13px Outfit weight 500 color #e0e0e0. Right-aligned: "4 879 км" 10px JetBrains Mono color rgba(255,255,255,0.30). Below text: 1px gradient line from rgba(255,255,255,0.04) left to transparent right.

   ROW 2 — Venus: dot radial-gradient(#f0d8a0, #c8a060). "Венера". "12 104 км". Same layout.

   ROW 3 — Earth (SELECTED): LEFT INDICATOR: 2px × 28px vertical bar at x=18, color #3edae0. Background: radial gradient from center rgba(62,218,224,0.06) to transparent. Dot: radial-gradient(#6db5e8, #2d7ab8). "Земя" in 13px white (#ffffff, not gray). Meta: "12 742 км · 1 спътник" in 10px JetBrains Mono rgba(255,255,255,0.40). RIGHT SIDE: Text "ЛЕТИ" positioned at x=270, font JetBrains Mono 9px weight 700, letter-spacing 0.1em, color #3edae0, with text-shadow: 0 0 8px rgba(62,218,224,0.5), 0 0 16px rgba(62,218,224,0.2). The text GLOWS.

   ROW 4 — Mars: dot radial-gradient(#e8a070, #c06030). "Марс". "6 779 км · 2 спътника".

   ROW 5 — Jupiter: dot radial-gradient(#f0d0a0, #c8a870). "Юпитер". "139 820 км · 95 спътника".

   ROW 6 — Saturn: dot radial-gradient(#f0dca0, #c8b070). "Сатурн". "116 460 км · 146 спътника".

   ROW 7 — Uranus: dot radial-gradient(#b0e8f0, #60b0c0). "Уран". "50 724 км · 28 спътника".

   ROW 8 — Neptune: dot radial-gradient(#5080e0, #3050b0). "Нептун". "49 528 км · 16 спътника".

6. SECTION HEADER (below planets): "ПЛАНЕТИ ДЖУДЖЕТА" same style as ПЛАНЕТИ header.

7. ROW 9 — Pluto: dot radial-gradient(#d0c0a0, #a09080). "Плутон". "2 377 км · 5 спътника".

SCROLLBAR: On the right edge of the content area (x=310), a 5px wide track. Thumb: 60px tall, rgba(255,255,255,0.08), border-radius 3px.

CRITICAL STYLING RULES:
- NO rounded rectangle panel shape — use the diagonal cuts described above
- NO solid borders around the panel — only the neon edge line
- Text must be READABLE — names at 90%+ white, values at 40%+ white
- The "ЛЕТИ" text must GLOW with visible text-shadow — it is neon text, not a button
- Stars must be visible through the right transparent edge of the panel
- The whole panel must feel like it EMERGES FROM THE LEFT EDGE OF THE SCREEN as a projection of light, not a floating card
- All text is in Bulgarian (Cyrillic script)
- Fonts: Outfit for names/headers, JetBrains Mono for numbers/values/labels
```

---

#### А4: Nav Item States (idle → hover → fly-trigger)
**Какво**: 3 стейта на един ред от списъка
**Защо**: ЛЕТИ е primary action — трябва да е discoverable при hover, но чисто в покой
**3 стейта**: (1) Idle: dot+name+meta, (2) Hover: brighter name, ЛЕТИ slides in from right, row tinted, (3) ЛЕТИ hover: glow intensifies, LASER LINE extends past panel edge into 3D space

**Stitch**: Dark bg (420x160). 3 row states stacked: IDLE (6px dot, "Земя" white, meta muted, thin gradient separator), HOVER (brighter, "ЛЕТИ" in VIVID cyan glow appearing right, subtle row highlight), FLY HOVER ("ЛЕТИ" VERY bright glow, thin horizontal LASER extending far right past panel — suggesting "you'll fly THIS way"). The laser is key — it connects the text action to the 3D destination. No boxes, no button shapes — just GLOWING TEXT and LIGHT LINES.

---

#### А5: Category Switch Animation
**Какво**: Как се сменя категория — цвят прелив + content crossfade
**Защо**: Преходът между категории трябва да е fluid, не abrupt
**Поведение**: Neon edge преливa от cyan→amber за 1.2s (минава през бяло). Иконата се запълва. Section headers/dots сменят цвят. Items crossfade 150ms.

**Stitch**: Dark bg (420x400). Show 2 states side by side: LEFT = Система (cyan neon edge, cyan dots, ☉ active), RIGHT = Съзвездия (amber neon edge, amber dots, ⟡ active). Between them: a TRANSITION frame showing the neon edge MID-BLEND (white/teal transitioning to amber), icons MID-SWITCH. Constellation items: "Орион" with amber dot, "Ori · Бетелгейз, Ригел" meta, amber "ЛЕТИ" button. Different data, different color, same structure.

---

### ГРУПА Б: КОДЕКС (десен панел, 4 компонента)

#### Б1: Codex Identity Block + Scan Reveal
**Какво**: Горната част — кръгъл thumbnail (илюминатор), име, subtitle, tags, scan ефект
**Защо**: Първото нещо което виждаш при отваряне. Scan-ът дава "discovering" усещане
**Поведение**: 2px бяла scan линия скенира надолу за 1.5s, разкривайки: thumbnail (64px circle с neon ring) → Name (20px, accent, bold) → Subtitle → Tags. Само при смяна на обект.

**Stitch**: Dark bg (400x180). Codex identity: LEFT 64px CIRCLE "porthole" with 1px VIVID cyan ring, inside blue-green sphere (Earth). Center/right: "ЗЕМЯ" 20px bold CYAN (not pale — VIVID), "Скалиста планета · 3-та от Слънцето" 11px 60% white. Tags: "обитаема" "атмосфера" "вода" — small pills, cyan tint bg, 1px border. A 2px horizontal white scan line at 50% height, content ABOVE it revealed, content BELOW dimmed. Show a second variant for AMBER theme: "ОРИОН" with amber ring, "Ловецът · Екваториално съзвездие", amber tags.

---

#### Б2: Codex Tabs (sliding dot)
**Какво**: 4 tabs — НАУКА | МИТОЛОГИЯ | НАБЛЮДЕНИЕ | ГАЛЕРИЯ — с dot индикатор
**Защо**: 4 типа информация за всеки обект. Dot вместо underline е по-fluid.
**Поведение**: Vertical separators между думите. Активната = accent color + 3px glow dot underneath. Click друг tab → dot SLIDES хоризонтално (200ms). Content crossfades.

**Stitch**: Dark bg (400x60). Two states: TOP "НАУКА" active (cyan text, 3px cyan glow dot below), others at 40% white. BOTTOM "НАБЛЮДЕНИЕ" active — dot has SLID to new position (show motion trail). Separators: thin 8px vertical lines at 10%. Also show AMBER variant where tabs are amber.

---

#### Б3: Stats Readouts (instrument panel)
**Какво**: Числени данни в instrument-panel стил (не cards, не grid)
**Защо**: Космически данни трябва да изглеждат като readouts на уред, не като уеб таблица
**Формат**: Label ляво (9px mono uppercase muted) ──gradient line── Value дясно (14px mono bold WHITE)
**Hover**: Value glow-ва, линията се засилва

**Stitch**: Dark bg (380x320). Section header "── ФИЗИЧЕСКИ ХАРАКТЕРИСТИКИ ──" (centered text between thin gradient lines, 9px mono). 4 readout rows: ДИАМЕТЪР→12 742 км, МАСА→5.97×10²⁴ кг, ГРАВИТАЦИЯ→9.81 м/с², ТЕМПЕРАТУРА→15 °C. One row in HOVER: value has VIVID cyan text-shadow glow, line brighter. Values must be CLEARLY WHITE (not gray), labels clearly muted. Show second section "── ОРБИТАЛНИ ДАННИ ──" with 2 more rows.

---

#### Б4: Codex Full Panel (composite)
**Какво**: Цялостният десен панел — assembled от Б1+Б2+Б3+text content+gallery grid
**Защо**: Трябва да видим как компонентите работят заедно
**Форма**: Огледален на навигатора — скосени LEFT ъгли, neon edge ВДЯСНО, gradient RIGHT(85%)→LEFT(transparent)
**Съдържание**: Identity block → Tabs → Intro paragraph (12px, 70% white, bold keyword accent) → Stats → Sections → Gallery thumbnails (3-column grid)

**Stitch prompt**:
```
Design a COMPONENT, not a full screen. Canvas size: 440px wide × 820px tall. Background: solid #040810 with 12 tiny (1px) white star dots scattered in the LEFT half to simulate stars visible through the panel's transparent left edge.

THE PANEL occupies the RIGHT side, from approximately x=100 to x=440.

SHAPE: MIRRORED version of the Navigator panel — this one is RIGHT-aligned:
- Top-right corner: square (connects to screen edge)
- Bottom-right corner: square
- Top-left corner: DIAGONALLY CUT at 45 degrees — left edge starts at y=40, top edge ends at x=120, creating a 40px diagonal slash
- Bottom-left corner: SAME diagonal — left edge ends at y=780, bottom edge starts at x=120
The panel is a mirror image of the Navigator — angular, shield-shaped, hugging the RIGHT edge.

BACKGROUND: Horizontal gradient from RIGHT to LEFT (opposite of Navigator):
- At x=440 (right edge): rgba(8, 12, 20, 0.88) — nearly opaque
- At x=270 (middle): rgba(8, 12, 20, 0.50) — semi-transparent
- At x=120 (left edge): rgba(8, 12, 20, 0.05) — stars show through
Backdrop-filter: blur(24px) on the RIGHT 60% only.

RIGHT EDGE NEON: 3px vertical line at x=438 (2px from right), full height, color #3edae0. Gradient glow bleeding 22px LEFTWARD from rgba(62,218,224,0.35) to transparent.

CONTENT (all with 20px right padding from neon line, content area roughly x=140 to x=410):

1. HEADER (y=14):
   LEFT: Text "КОДЕКС" — Outfit 11px weight 700 letter-spacing 0.1em uppercase, color rgba(255,255,255,0.55).
   RIGHT at x=408: Close chevron "‹" — 14px, color rgba(255,255,255,0.2). On hover it would brighten.

2. IDENTITY BLOCK (y=50):
   LEFT: 64px circle at (160, 82). Border: 1px solid rgba(62,218,224,0.35). Inside: radial-gradient(circle at 35% 30%, #6db5e8, #2d7ab8 55%, #1a5c40 85%) — Earth sphere. Inner shadow: inset 0 0 12px rgba(0,0,0,0.4) — makes it look like a PORTHOLE/viewport.
   RIGHT of circle (starting x=240):
   - "ЗЕМЯ" — Outfit 20px weight 800, color #3edae0 (vivid cyan, NOT faded). Letter-spacing 0.04em.
   - "Скалиста планета · 3-та от Слънцето" — Outfit 11px, color rgba(255,255,255,0.60).
   - Three tag pills inline (y=106): Each pill is 44px×18px, background rgba(62,218,224,0.06), border 1px solid rgba(62,218,224,0.15), border-radius 3px. Text inside: 8px JetBrains Mono weight 600 uppercase color rgba(62,218,224,0.75). Content: "обитаема", "атмосфера", "вода".

   SCAN LINE: A 2px horizontal line at y=90, spanning x=140 to x=410. Color: rgba(255,255,255,0.5). This line represents the scan reveal mid-point. Content ABOVE this line is at full opacity. Content BELOW is at 30% opacity (not yet "scanned"). This is a FROZEN MOMENT of the scan animation.

3. TAB BAR (y=130):
   Four words in a row with 6px vertical line separators (height 8px, color rgba(255,255,255,0.08)) between each:
   "НАУКА" — 10px Outfit weight 600, letter-spacing 0.06em, uppercase, color #3edae0 (active)
   "МИТОЛОГИЯ" — same font, color rgba(255,255,255,0.35)
   "НАБЛЮДЕНИЕ" — same, rgba(255,255,255,0.35)
   "ГАЛЕРИЯ" — same, rgba(255,255,255,0.35)
   Below "НАУКА": a 3px circle dot, color #3edae0, with box-shadow: 0 0 6px rgba(62,218,224,0.5). This dot would SLIDE to other tabs on click.

4. INTRO TEXT (y=165):
   Paragraph: "**Земята** е третата планета от Слънцето и единственото известно небесно тяло, на което съществува живот. Около 71% от повърхността е покрита с вода."
   Font: Outfit 12px, line-height 1.7, color rgba(255,255,255,0.70).
   The word "Земята" is: weight 700, color #3edae0. All other text is normal weight, 70% white.
   Max-width: 260px (wraps within panel).

5. SECTION HEADER (y=240):
   Centered text "ФИЗИЧЕСКИ ХАРАКТЕРИСТИКИ" between two thin gradient lines.
   Lines: 1px height, gradient from rgba(62,218,224,0.12) at text edge to transparent at panel edge, spanning ~60px each side.
   Text: 9px JetBrains Mono weight 700 letter-spacing 0.1em uppercase, color rgba(255,255,255,0.30).

6. STATS READOUTS (y=265, 4 rows, each 22px tall):
   Row format — all on one line:
   LEFT: label in 9px JetBrains Mono, color rgba(255,255,255,0.35), uppercase. Ex: "ДИАМЕТЪР"
   CENTER: thin 1px gradient line from rgba(62,218,224,0.06) to transparent, filling space between label and value
   RIGHT: value in 14px JetBrains Mono weight 700, color #ffffff (pure white, NOT gray). Ex: "12 742 км"
   "км" / "кг" / "м/с²" unit suffixes: 10px weight 400 color rgba(255,255,255,0.40).

   Row 1: ДИАМЕТЪР → 12 742 км
   Row 2: МАСА → 5.97 × 10²⁴ кг
   Row 3 (HOVER STATE): ГРАВИТАЦИЯ → 9.81 м/с² — value has text-shadow: 0 0 8px rgba(62,218,224,0.4), the gradient line is at 12% opacity instead of 6%
   Row 4: ТЕМПЕРАТУРА → 15 °C средна

7. SECTION HEADER (y=360): "ОРБИТАЛНИ ДАННИ" — same style as above.
   2 readout rows:
   РАЗСТОЯНИЕ → 1.0 AU
   ПЕРИОД → 365.25 дни

8. SECTION HEADER (y=420): "СПЪТНИЦИ"
   Text paragraph: "Земята има **един** естествен спътник — **Луната**. Диаметър 3 474 км, разстояние 384 400 км." Same body text style. "един" and "Луната" in weight 700 color #3edae0.

9. SECTION HEADER (y=500): "АТМОСФЕРА"
   Text: "78% азот, 21% кислород, 0.93% аргон. Налягане: **101 325 Pa**." Percentage numbers in JetBrains Mono.

10. BOTTOM FADE (y=580+): Content fades out via linear-gradient overlay from transparent to rgba(8,12,20,0.88) over 60px — suggesting more content below (scrollable).

SCROLLBAR: At x=415, 5px wide track. Thumb: 80px tall, rgba(255,255,255,0.08), border-radius 3px. Positioned at top (showing we're at scroll position 0).

CRITICAL STYLING RULES:
- The panel shape MUST have diagonal cuts on left side (mirrors Navigator's right-side cuts)
- NO standard borders — only the neon edge line on the right
- ALL values in JetBrains Mono — PURE WHITE (#ffffff), clearly readable
- ALL accent text (names, keywords) in VIVID #3edae0 — not faded, not dimmed
- Body text at 70% white — clearly readable, not strain-inducing
- The gradient transparency on the LEFT edge lets space show through
- Stats are INSTRUMENT READOUTS (label—line—value), not cards in boxes
- Section headers are EMBEDDED IN LINES (like HTML fieldset), not standalone bold text
- Everything in Bulgarian (Cyrillic)
```

---

### ГРУПА В: FLOATING ЕЛЕМЕНТИ (4 компонента)

#### В1: SensorReadout (holographic projection от 3D обект)
**Какво**: Floating card свързана с connector линия до 3D обект
**Защо**: Бърз preview (5 реда) при click — не е панел, е проекция ДО обекта
**Поведение**: Точка (4px)→connector line→card scale(0→1, 250ms). Scanbeam пулсира по линията. Следва обекта.
**Данни за планета**: Тип (Скалиста/Газов гигант), Диаметър, Спътници, Температура, Факт
**Данни за Слънце**: Тип (G2V), Диаметър, Температура, Маса — в AMBER
**Данни за звезда**: Спектрален тип, Магнитуд, Разстояние, Съзвездие, "Има екзопланети" hint

**Stitch prompt**:
```
Design a COMPONENT, not a full screen. Canvas size: 520px wide × 320px tall. Background: solid #040810 with 8 tiny (1px) white star dots scattered.

PLANET SPHERE (left area):
At position (80, 180), draw a circle 26px diameter. Fill: radial-gradient(circle at 35% 30%, #6db5e8, #2d7ab8 55%, #1a5c40 85%). This represents Earth. Around it: a faint 1px ring at 34px diameter, color rgba(62,218,224,0.3) — the selection ring.

CONNECTOR LINE:
A straight 1px line from the planet center (80, 180) diagonally UP-RIGHT to the card anchor point (280, 60). Color: rgba(62, 218, 224, 0.25). On this line at approximately 40% distance from planet: a BRIGHT DOT (3px diameter, color #3edae0, with 6px glow in rgba(62,218,224,0.5)). This dot represents a scanning pulse traveling along the connector.

FLOATING CARD (right area):
Positioned at (280, 30), size 200px × 160px.
Background: NO solid fill. Instead: radial gradient from center rgba(8,12,20,0.7) fading to rgba(8,12,20,0.0) at edges — the card DISSOLVES into space at its borders. NO border. NO border-radius.
Subtle backdrop-filter: blur(16px) in the center 70% of the card.

CARD CONTENT:
Line 1 (y=14): Three elements centered on one line — a thin gradient line (40px, from rgba(62,218,224,0.15) to transparent) on LEFT, text "ЗЕМЯ" in 13px JetBrains Mono weight 700 color #3edae0 in CENTER, same gradient line mirrored on RIGHT. Like: "──── ЗЕМЯ ────"

Lines 2-5 (y=38, 54, 70, 86, each 16px apart): Data readout rows. Each row has:
- LEFT: label in 9px JetBrains Mono, color rgba(255,255,255,0.35), uppercase
- RIGHT: value in 11px JetBrains Mono, weight 600, color rgba(255,255,255,0.85)
Row data: "ТИП → Скалиста", "ДИАМЕТЪР → 12 742 км", "СПЪТНИЦИ → 1", "ТЕМПЕРАТУРА → 15 °C"
Between label and value: thin gradient line from rgba(255,255,255,0.04) to transparent.

Line 6 (y=120): Thin 1px horizontal line, rgba(255,255,255,0.06), spanning 160px centered.

Line 7 (y=138): Text "КОДЕКС →" in 10px weight 600, color #3edae0, with text-shadow: 0 0 6px rgba(62,218,224,0.4). Centered. This is a clickable text link, NOT a button with background.

SECOND VARIANT (below, at y=200):
Same layout but for SUN — amber theme:
Planet circle: 30px, radial-gradient(#fff8e0, #ffd54f 40%, #ff9800 75%), with warm glow.
Connector line: rgba(232,168,64,0.25), pulse dot in #e8a840.
Card title: "── СЛЪНЦЕ ──" in #e8a840.
Values: "ТИП → Звезда G2V", "ДИАМЕТЪР → 1 391 000 км", "ТЕМПЕРАТУРА → 5 778 K", "МАСА → 1.989×10³⁰ кг".
"КОДЕКС →" in #e8a840 with amber glow.

CRITICAL: The card must look like a HOLOGRAPHIC PROJECTION floating in space — no hard edges, no visible container boundaries. It fades into the void. The connector line with its traveling pulse dot creates a visual TETHER between the 3D object and the data.
```

---

#### В2: Star Info Card (connector scanbeam)
**Какво**: Card при click на звезда — с wavy connector path и 3 пулсиращи scanbeams
**Защо**: Различно от SensorReadout — по-детайлно, с ПОВЕЧЕ бутон за Codex
**Данни**: Star name (14px bold), Magnitude, Distance+Constellation, "Има екзопланети" hint (cyan), "ПОВЕЧЕ →" button

**Stitch**: Dark starfield bg (500x250). LEFT: bright star point (white core + 4-ray diffraction spikes, like real star shader). WAVY connector path (not straight — organic curve, 1px white at 30%) from star to card. 3 small bright dots traveling along path at different speeds. RIGHT: glass card with star name "Бетелгейз" (14px bold), "m0.4" right-aligned, "700 св.г. · Орион" below, "ПОВЕЧЕ →" in cyan glow text at bottom. The connector path should feel ALIVE — not static.

---

#### В3: Warp HUD (flight telemetry — no background)
**Какво**: Floating text+progress при полет — НУЛА background, НУЛА glass
**Защо**: Не трябва да закрива streaking stars и warp ефекта
**Елементи**: Destination (10px mono cyan), Speed (32px bold "0.34c"), Progress bar (2px gradient), ETA, "ESC ОТКАЗ" (red)
**Engine context**: Flight phases: aligning(1.5s)→pausing(0.8s)→flying(4-18s). Warp intensity curve ramps up 0-30%, cruises, ramps down last 20%.

**Stitch**: Dark bg with HORIZONTAL STREAKING STAR LINES (thin white-blue lines, motion blur effect). Bottom-center, NO panel: "КУРС КЪМ МАРС" (10px mono VIVID cyan, 0.14em spacing), "0.34c" (32px bold mono white, "c" in cyan), 200px progress line (2px, filled 45% with VIVID cyan gradient), "ETA 2.4 сек · 0.7 AU" (10px muted), "ESC ОТКАЗ" (VIVID red, no border). Everything floating on transparent space. Stars streak THROUGH the text. IMPORTANT: speed number "0.34" should feel MASSIVE and IMPACTFUL.

---

#### В4: Preview Sphere Card (scan data)
**Какво**: Когато потребител кликне планета в Navigator но тя не е видима в 3D — появява се preview sphere с data card
**Защо**: Позволява "preview" на планета преди да летиш до нея. Engine блокира 3D interaction докато е отворен.
**Елементи**: "СКАНИРАНЕ" header, Planet name + type + ordinal, stats (diameter, moons, temp), fact quote, ">>> ЛЕТИ ТАМ >>>" primary action, "ЗАТВОРИ" secondary

**Stitch**: Dark bg (400x500). CENTER: Implied 3D sphere preview area (200x200 circle outline, subtle, suggesting a holographic sphere will render here). RIGHT of sphere: scan data card — "СКАНИРАНЕ" header in 9px mono cyan, scanner beam animation line across card. Below: planet name "Нептун" in cyan 16px, "Ледена планета · 8-ма планета" subtitle. Stats: 3 readout rows. Fact quote in italic 11px, dashed top border. Two actions: ">>> ЛЕТИ ТАМ >>>" in VIVID cyan glow (primary), "ЗАТВОРИ" in muted (secondary).

---

### ГРУПА Г: CHROME (горе/долу, 6 компонента)

#### Г1: Solar Compass (direction arc)
**Какво**: Half-ellipse дъга с жълта Sun точка — ориентация
**Защо**: Винаги знаеш къде е "дома" (Слънцето)
**Поведение**: Точката slide-ва по дъгата. Center=пред теб. Edges=90°. Зад теб=fade. "НАЧАЛО" вдясно е clickable→fly home.

**Stitch**: Dark bg (300x60). Thin half-ellipse arc (180px, 1px 15% white). YELLOW dot (8px, WARM glow #FDB813) at center. "☉" yellow left. "НАЧАЛО" muted right (hover→yellow glow). "2.4 AU" mono below. Second state: dot near edge (dimmer). The yellow should match Sun's shader color #FDB813 — warm, not cold.

---

#### Г2: Breadcrumb (location path)
**Какво**: "Млечен път › Слънчева система › Земя"
**Защо**: Контекст — "къде съм". Clickable segments за навигация назад.
**Адаптивно по сцена**: Galaxy="Млечен път › Слънчева система", StarDetail="Млечен път › α Centauri", ConstellationDetail="Млечен път › Орион", SpacecraftDetail="Млечен път › Слънчева система › JWST"

**Stitch**: Dark bg (450x30). "Млечен път" 11px 30% opacity → "›" 15% → "Слънчева система" 40% → "›" → "Земя" VIVID cyan 600wt. Hover on "Слънчева система" → brightens to 70%. Show 4 breadcrumb variants for each scene type.

---

#### Г3: ESC Indicator (dynamic context)
**Какво**: Показва текущото действие на ESC
**Защо**: Решава проблем #6 — ESC прави 5 различни неща
**5 стейта**: Nothing selected (hidden), Planet orbit ("Деселектирай"), Codex open ("Затвори кодекс"), Flight active ("Спри полета" — RED PULSING), Star detail ("Назад към Млечен път")

**Stitch**: Dark bg (350x200). 5 states stacked vertically: (1) hidden, (2) kbd "ESC" + "Деселектирай" muted, (3) "ESC" + "Затвори кодекс" muted, (4) "ESC" + "Спри полета" in VIVID RED with pulsing glow, (5) "ESC" + "Назад към Млечен път" muted. The RED state must feel URGENT — pulsing opacity, red glow on text.

---

#### Г4: Planet Context Bar (prev/next)
**Какво**: "← Венера · Земя · Марс →" при planet orbit
**Защо**: Бързо превключване между планети без Navigator
**Engine**: goToPlanet() sequence: clearCameraTarget→selectPlanet→rAF→setCameraTarget → camera lerps 1.5s between orbits

**Stitch**: Dark bg (400x50). Centered: "← Венера" muted, "·" 15%, "Земя" VIVID cyan bold + 3px cyan dot below, "·", "Марс →" muted. Subtle glass bg. Hover on "Марс →" → brightens. Show the TRANSITION state where camera is MOVING: Земя fading out, Марс text sliding to center and becoming cyan.

---

#### Г5: Scene Back Button
**Какво**: Бутон долу-ляво за връщане при non-galaxy сцени
**Защо**: Във всяка detail сцена трябва ясен изход
**3 варианта**: "← Към Млечния път" (от constellation/star detail), "← Слънчева система" (от spacecraft), формата е glow text, не button box
**Engine**: swapToGalaxy() → restores saved camera, 600ms warp transition

**Stitch**: Dark bg (300x120). 3 back button variants stacked: "← Към Млечния път" in cyan glow text (constellation context), "← Слънчева система" in amber glow text (star detail context), "← Слънчева система" in green glow text (spacecraft context). On hover: glow intensifies, subtle scan line passes through text. No box, no border — JUST GLOWING TEXT with directional arrow.

---

#### Г6: Quiz Engagement Pill
**Какво**: "● Готов за въпрос за Земята?" — green dot + text, subtle
**Защо**: Engagement след 30s. Fade out ако не кликне за 15s.
**Engine**: useEngagementStore tracks viewing duration, quiz history

**Stitch**: Dark bg (350x40). Green dot (6px, #4ade80, VIVID glow) + "Готов за въпрос за Земята?" green 11px 600wt. Hover: brighter glow. Barely-there glass bg. Should feel INVITING not ANNOYING — like a gentle pulse of life in the UI.

---

## STITCH WORKFLOW

### Инструменти
- `generate_screen_from_text` — генерира screen от prompt (model: GEMINI_3_1_PRO)
- `edit_screens` — редактира съществуващ screen с инструкции
- `generate_variants` — създава 1-5 варианта (REFINE / EXPLORE / REIMAGINE)
- `enhance-prompt` — Stitch skill за подобряване на промпти преди генериране

### Процес за всеки компонент
1. Подаваме pixel-perfect English prompt чрез `generate_screen_from_text`
2. Ревю: Ако е близо но не перфектно → `edit_screens` с корекции
3. Ако стилът е грешен → `generate_variants` с REIMAGINE (3 варианта)
4. Ако е добро но искаме polish → `generate_variants` с REFINE (2 варианта)
5. Одобрен компонент → продължаваме с следващия

### Ред на генериране

**Вълна 1 — Core Panels** (3 Stitch calls):
1. А3: Navigator Full Panel — основният ляв панел
2. Б4: Codex Full Panel — основният десен панел
3. В1: SensorReadout — floating projection

**Вълна 2 — Interactions** (3 Stitch calls):
4. А4: Nav Item States — idle/hover/fly
5. В2: Star Info Card — connector scanbeam
6. В3: Warp HUD — flight telemetry

**Вълна 3 — Identity & Data** (3 Stitch calls):
7. Б1: Identity Block + Scan
8. Б3: Stats Readouts
9. В4: Preview Sphere Card

**Вълна 4 — Chrome** (3 Stitch calls):
10. Г1: Compass + Г2: Breadcrumb (combined)
11. Г3: ESC Indicator + Г5: Scene Back Button (combined)
12. А5: Category Switch Animation

**Вълна 5 — Minimized States** (2 Stitch calls):
13. А1: Neon Edge Beacon + А2: Icon Rail (combined)
14. Б2: Codex Tabs + Г4: Context Bar + Г6: Quiz Pill (combined)

---

## VERIFICATION

1. Stitch генерира всеки компонент по отделно
2. Review: достатъчно VIVID ли е? Не е ли AI slop? Виждат ли се glow ефектите?
3. Iterate: ако е прекалено бледо → повтаряме с "MAKE IT MORE VIVID, MORE NEON, LESS CORPORATE"
4. Composite mockup: сглобяваме всички одобрени компоненти в 4 full-screen layouts (по един за всяка сцена)
5. React имплементация: файл по файл, тестваме с `npm run check`

## КЛЮЧОВИ ФАЙЛОВЕ ЗА МОДИФИКАЦИЯ

- `src/components/ui/glass.css` — нов design system (neon edges, clip-paths, glow utilities)
- `src/components/ui/MainHUD.tsx` → преработен с diagonal cuts, neon edge, ЛЕТИ laser
- `src/components/ui/DetailPanel.tsx` + `StellarCodex.tsx` → преработен identity, scan, instrument readouts
- `src/components/SensorReadout.tsx` → floating holographic card с connector
- `src/components/StarInteraction.tsx` → нов info card дизайн
- `src/components/ui/HudAnimations.tsx` → нови анимации (neon transitions, laser lines, scanbeam)
- `src/components/ui/WarpTelemetry.tsx` → нов transparent overlay при flight
- `src/App.tsx` → нов layout, ESC indicator, breadcrumb, scene-aware UI switching
- `src/stores/usePanelStore.ts` → scene-aware panel state, simplified IDs

## КАКВО УМИРА
- `ItemOverlay.tsx` — данните отиват директно в Кодекс
- `POIPanel.tsx` — merged в Навигатор
- `NavigationSelector.tsx` — заменен от inline ЛЕТИ бутон
- `CommandPalette.tsx` — функционалността е в search на Навигатор
