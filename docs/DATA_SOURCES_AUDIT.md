# Data Sources Audit — Готови текстове за Кодекса

> Дата: 2026-03-22
> Цел: Намиране на **верифицирани, нерегенерирани текстове** от официални източници за попълване на образователния Codex.

---

## Резюме

Търсихме из 50+ репозиторита, API-та и бази данни. Ето какво съществува реално:

### Златни находки

| Източник | Какво | Записи с текст | Лиценз | Формат |
|---|---|---|---|---|
| **Open Exoplanet Catalogue** | Описания на екзопланетни системи | **716** от 4,081 | MIT | XML (`<description>`) |
| **Stellarium `bg.po`** | **Готови БГ преводи** на 60 sky culture описания | ~675 KB текст | GPL-2.0+ | PO (gettext) |
| **Stellarium `modern/description.md`** | 88 съзвездия с митология | **88** пълни | CC BY-SA 4.0 | Markdown |
| **cyschneck/iau-star-names** | Етимология на звездни имена | **541** с Origin поле | MIT-like | CSV |
| **NOIRLab Constellations** | Multi-paragraph статии за 88 съзвездия | **88** | CC BY 4.0 | HTML (scraping) |
| **NASA APOD** | Научни описания на астрономически обекти | **~11,000** | Public domain | JSON API |
| **NASA Image Library** | Описания с NASA изображения | **140,000+** | Public domain | JSON API |

---

## 1. Екзопланети

### 1.1 Open Exoplanet Catalogue (OEC) — ОСНОВЕН ИЗТОЧНИК

- **Repo**: `github.com/OpenExoplanetCatalogue/open_exoplanet_catalogue`
- **Bulk download**: `github.com/OpenExoplanetCatalogue/oec_gzip` → `systems.xml.gz`
- **Лиценз**: MIT (free use with attribution + scientific reference)
- **Обновяване**: Ежедневно
- **Общо**: 4,081 системи в XML
- **С `<description>`**: ~716 системи (17.5%)
- **Качество**: Ръчно писани от астрономи + citizen scientists

**Примери**:
```xml
<!-- Kepler-90 -->
"KOI-351 is the first seven planet system discovered by Kepler.
It is somewhat similar to our own Solar System, but much more compact."

<!-- TRAPPIST-1 -->
"Astronomers have found this system of seven Earth-sized planets
just 40 light-years away..."

<!-- 51 Peg b -->
"51 Pegasi is a Sun-like star in the constellation Pegasus.
The planet is also called Bellerophon."
```

**Действие**: Скрипт `scripts/fetch-oec-descriptions.mjs`:
1. Download `systems.xml.gz`
2. Parse всички `<description>` тагове
3. Map към нашите exoplanets.json записи по hostname/planet name
4. Output `public/data/exoplanet-descriptions.json`

### 1.2 NASA Exoplanet Archive — САМО числа

- **API**: `exoplanetarchive.ipac.caltech.edu/TAP/sync`
- Няма `description` или `notes` колона в TAP API
- `disc_refname` дава научна публикация, `disc_facility` — телескоп
- **Извод**: Полезно за параметри, НЕ за текстове

### 1.3 NASA science.nasa.gov — AUTO-GENERATED

- Всяка планета има шаблонно изречение: "X is a Y exoplanet that orbits a Z-type star..."
- **Извод**: Безполезно — генерирано от числа

### 1.4 Exoplanet.eu — САМО числа

- TAP API без description колони
- Web UI има "Remarks" но не е bulk-downloadable

---

## 2. Съзвездия (88 IAU)

### 2.1 Stellarium `modern/description.md` — НАЛИЧНО

- **Файл**: `skycultures/modern/description.md` в `Stellarium/stellarium`
- **Съдържание**: Всички 88 съзвездия с митология, забележителни звезди, DSO
- **Обем**: ~15,500 думи
- **Качество**: 2-8 изречения на съзвездие (Cygnus/Lyra: 6+, Fornax: 1-2)
- **Лиценз**: CC BY-SA 4.0
- **Raw URL**: `https://raw.githubusercontent.com/Stellarium/stellarium/master/skycultures/modern/description.md`

### 2.2 NOIRLab 88 Constellations Project — НАЙ-БОГАТ

- **URL**: `https://noirlab.edu/public/education/constellations/{name}/`
- **Съдържание**: Multi-paragraph статии за всяко съзвездие
- **Включва**: Митология, наблюдателни съвети, забележителни звезди, DSO guide, исторически произход
- **Качество**: По-богато от Stellarium — пълни образователни статии
- **Лиценз**: **CC BY 4.0** — най-свободният възможен
- **Достъп**: Scraping на 88 страници (r.jina.ai)

### 2.3 Stellarium Bulgarian translations — ГОТОВИ БГ ТЕКСТОВЕ

- **Файл**: `po/stellarium-skycultures-descriptions/bg.po` в `Stellarium/stellarium`
- **Обем**: 675 KB
- **Съдържание**: Български преводи на ВСИЧКИ 60 skyculture описания
- **Лиценз**: GPL-2.0+
- **Формат**: PO (gettext) — лесен за parse
- **Действие**: Parse bg.po → извличане на БГ текстове → merge с constellation data

### 2.4 60+ Sky Cultures с описания

Stellarium main repo (`skycultures/` директория):

| Култура | Съзвездия | Специално |
|---|---|---|
| `modern` | 88 | Пълна IAU митология |
| `greek_almagest` | 48 | Птолемеевите оригинални описания |
| `arabic_indigenous` | ~80+ | `names_dictionary.md` с легенди |
| `chinese` | ~300 Xingguan | Небесната бюрокрация |
| `indian` | 27 Nakshatra | Ведическа система |
| `egyptian` | 28 | Богове + декани |
| `babylonian_mulapin` | ~70 | MUL.APIN глинени плочки |
| + 53 други култури | varies | Маори, инуити, навахо, ацтеки... |

---

## 3. Звезди

### 3.1 cyschneck/iau-star-names — ЕТИМОЛОГИЯ

- **Repo**: `github.com/cyschneck/iau-star-names`
- **Файл**: `iau_proper_stars.csv`
- **Записи**: **541 IAU звезди**
- **Ключови колони**:
  - `Origin` — пълна етимология (параграфи!)
  - `Ethnic-Cultural_Group_or_Language` — Arabic, Greek, Latin, Chinese, Hawaiian...
  - `HIP` — за cross-ref с нашия HYG каталог
  - `Reference` — научна цитация
  - `Date of Adoption` — дата на IAU приемане

**Примери**:
```
Achernar: "Arabic name meaning the End of the River; originally used for
theta Eri... The name was transferred to alpha Eri in the Early Modern Era
when the constellation was extended south."

Achird: "The proper name Achird was apparently first applied to Eta Cassiopeiae
in the Skalnate Pleso Atlas of the Heavens published in Slovakia in 1950..."
```

### 3.2 Stellarium `common_star_names.fab`

- **Файл**: `stars/hip_gaia3/common_star_names.fab` в main repo
- **Записи**: 554 IAU proper star names → HIP mapping
- **Формат**: `HIP|_("Name") 2`
- **Няма описания**, но дава точния mapping name→HIP

### 3.3 Jim Kaler's STARS — 751 звезди (COPYRIGHTED)

- **URL**: `stars.astro.illinois.edu/sow/sowlist.html`
- 200-1000 думи на звезда, професионален астроном
- **Лиценз**: Copyrighted — НЕ може да се ползва директно
- **Извод**: Референция за качество, не за data

### 3.4 Stellarium `arabic_indigenous/names_dictionary.md`

- Арабски имена + транслитерация + английско значение + легенди
- Покрива: Алдебаран, Бетелгейзе, Ригел, Вега, Алтаир, Денеб...
- **Лиценз**: CC BY-NC-ND 4.0 (no derivatives — внимание!)

---

## 4. Deep Sky Objects (мъглявини, галактики, купове)

### 4.1 Реалността: НИКОЯ DSO база няма готови текстове

- **OpenNGC** (13,000 обекта) — координати, магнитуди, типове. Без описания.
- **SIMBAD** — техническа cross-ID база. Без prose.
- **VizieR** — 20,000 каталога с числа. Без текст.
- **d3-celestial** — GeoJSON. Без текст.

### 4.2 Най-добри scraping targets

| Източник | Обекти | Качество | Лиценз |
|---|---|---|---|
| **SEDS Messier** (`messier.seds.org`) | 110 | Multi-paragraph | Educational use |
| **Hubble Messier Catalog** (`science.nasa.gov/...hubble-messier-catalog/`) | 110 | NASA-quality | Public domain |
| **KStars `info_url.dat`** | **1,100+** обекта → Wikipedia URLs | Validated mapping | GPL-2.0 |
| **Celestia `galaxies.dsc`** | 30,000+ → SEDS/SIMBAD URLs | URL mapping | GPL-2.0 |
| **Stellarium `common_names.tab`** | **1,500+** → Wikipedia article titles | Best mapping | AGPL-3.0 |

### 4.3 NASA APOD — СКРИТА ЗЛАТНА МИНА

- **API**: `api.nasa.gov/planetary/apod?api_key=DEMO_KEY`
- **Записи**: ~11,000 от 1995 г.
- **Поле `explanation`**: 100-300 думи научно описание от професионален астроном
- **Покрива**: мъглявини, галактики, планети, луни, купове, свръхнови, космически апарати
- **Лиценз**: Public domain
- **Rate limit**: DEMO_KEY = 30/hr, personal key = 1000/hr
- **Действие**: Fetch all → индексирай по обект → match с нашите DSO

### 4.4 NASA Image & Video Library

- **API**: `images-api.nasa.gov/search?q={query}&media_type=image`
- **Записи**: 140,000+
- **Поле `description`**: 50-200 думи
- **Без API key**
- **Лиценз**: Public domain

---

## 5. Космически мисии и апарати

### 5.1 TheSpaceDevs Launch Library 2 — ОСНОВЕН

- **API**: `ll.thespacedevs.com/2.2.0/`
- **Записи с текст**:
  - 601 spacecraft (1-3 изречения)
  - 39 програми (3-5 изречения)
  - 853 космонавти (5-8 изречения биография)
  - 1,112+ събития (1-2 изречения)
- **Качество**: Фактически, верифицирани
- **Rate limit**: 15 req/hr (free), повече с Patreon
- **Лиценз**: Free for non-commercial
- **Добави `?mode=detailed`** за максимум данни

### 5.2 NSSDC Master Catalog — НАЙ-ПОДРОБЕН

- **URL**: `nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id={COSPAR_ID}`
- **Качество**: Multi-paragraph, official NASA, детайлни мисийни описания
- **Проблем**: Няма JSON API — само HTML
- **Действие**: Scrape с r.jina.ai за top 50 мисии

---

## 6. Планетарни повърхностни обекти

### 6.1 Stellarium `nomenclature.fab`

- **Файл**: `data/nomenclature.fab` в main Stellarium repo
- **Записи**: 800+ повърхностни обекти (кратери, планини, морета)
- **Тела**: Luna, Mars, Mercury, Venus, Callisto, Titan, Ceres...
- **Полета**: ID, име, тип, lat/lon, размер, етимология/произход
- **Лиценз**: GPL-2.0+

### 6.2 USGS Gazetteer

- **URL**: `planetarynames.wr.usgs.gov`
- **Записи**: 9,003 лунни обекта, 2,000+ марсиански
- **Полета**: Name, Target, Diameter, Lat, Lon, Type, **Origin** (кой/какво е кръстено)
- **Формат**: CSV/KML download
- **Лиценз**: Public domain

---

## 7. Допълнителни Stellarium ресурси

### 7.1 Файлове в main repo

| Файл | Записи | Данни |
|---|---|---|
| `nebulae/default/names.dat` | 950+ DSO | Общоприети имена + атрибуция |
| `nebulae/default/discovery.dat` | 219 | Messier+Caldwell: година, откривател |
| `nebulae/default/textures.json` | 225+ | Текстурни overlay-и с credits |
| `data/ssystem_minor.ini` | 200+ | Астероиди, комети, джуджета |
| `data/ssystem_1000comets.ini` | 1000+ | Исторически комети с орб. елементи |
| `plugins/Novae/resources/novae.json` | 49 | Нови (1892-2025) |
| `plugins/Supernovae/resources/supernovae.json` | 50 | Исторически свръхнови (185 AD-2023) |
| `plugins/MeteorShowers/resources/MeteorShowers.json` | 52 | Метеорни потоци |
| `stellarium-data/exoplanets/habitable.csv` | 59 | Потенциално обитаеми + ESI индекс |
| `stellarium-data/exoplanets/names.csv` | 601 | Име ↔ звезда mapping |

### 7.2 `common_names.tab` (stellarium-skycultures repo)

- **1,500+ обекта** с pipe-delimited:
  - Object ID (каталожно обозначение)
  - English name
  - **Wikipedia article title** — готова scraping карта!
  - Model type (planet, constellation, dso, asterism, tle_satellite)
  - Source references
- **AGPL-3.0** — съвместим с проекта

---

## 8. Допълнителни бази

### 8.1 OpenStax Astronomy 2e

- **URL**: `openstax.org/books/astronomy-2e/`
- Пълен университетски учебник
- **Лиценз**: CC BY 4.0
- Полезен за контекстни текстове (звездна еволюция, типове, галактики)

### 8.2 nashetty/celestial-objects-database (GitHub)

- SQL с `meaning` колона (етимология) за ~140 обекта
- Покрива: 14 планети, 294 луни, 88 съзвездия, 103 звезди, 37 галактики

### 8.3 Odiend1/messier-api (GitHub)

- 110 Messier обекта в JSON
- Полета: viewingDifficulty, viewingSeason, constellation — уникални метаданни
- **MIT лиценз**

---

## Приоритизиран план за действие

### Фаза 1 — Незабавно (parse existing, no API calls)

| Действие | Записи | Усилие |
|---|---|---|
| Parse OEC `systems.xml.gz` → exoplanet descriptions | 716 | Нисък |
| Parse Stellarium `bg.po` → БГ constellation текстове | 60 cultures | Нисък |
| Parse `iau_proper_stars.csv` → star etymology | 541 | Нисък |
| Parse `nomenclature.fab` → surface features | 800+ | Нисък |
| Parse `discovery.dat` → Messier/Caldwell discoverers | 219 | Нисък |
| Parse `habitable.csv` → habitability index | 59 | Нисък |

### Фаза 2 — Scraping (r.jina.ai, без rate limit проблеми)

| Действие | Записи | Усилие |
|---|---|---|
| NOIRLab 88 constellation articles | 88 | Среден |
| Hubble Messier Catalog pages | 110 | Среден |
| SEDS Messier descriptions | 110 | Среден |
| NSSDC top 50 spacecraft | 50 | Среден |

### Фаза 3 — API fetching

| Действие | Записи | Усилие |
|---|---|---|
| NASA APOD full archive → index by object | ~11,000 | Среден |
| NASA Image Library search per DSO | ~500 | Среден |
| TheSpaceDevs programs + spacecraft | 640 | Среден (rate limited) |
| JPL SBDB asteroid naming citations | ~100 | Нисък |
| USGS Gazetteer Moon/Mars features | 11,000+ | Среден |

### Фаза 4 — Обогатяване

| Действие | Записи | Усилие |
|---|---|---|
| KStars `info_url.dat` → Wikipedia scrape per DSO | 1,100+ | Висок |
| Stellarium `common_names.tab` → Wikipedia scrape | 1,500+ | Висок |
| NOAA SWPC realtime space weather | Realtime | Среден |

---

## Лицензна съвместимост (AGPL-3.0 проект)

| Източник | Лиценз | Съвместим? |
|---|---|---|
| Open Exoplanet Catalogue | MIT | **Да** |
| Stellarium main repo | GPL-2.0+ | **Да** |
| Stellarium skycultures (separate repo) | AGPL-3.0 | **Да** |
| cyschneck/iau-star-names | MIT-like | **Да** |
| NOIRLab | CC BY 4.0 | **Да** |
| NASA (APOD, Image Library, SBDB, USGS) | Public domain | **Да** |
| Wikipedia | CC BY-SA 3.0/4.0 | **Да** (share-alike) |
| OpenStax | CC BY 4.0 | **Да** |
| Stellarium `arabic_indigenous` | CC BY-NC-ND 4.0 | **Внимание** — no derivatives |
| TheSpaceDevs | Free non-commercial | **Да** (AGPL е non-commercial compatible) |
| Jim Kaler's STARS | Copyrighted | **НЕ** |
| Ian Ridpath Star Tales | Copyrighted | **НЕ** |

---

## 9. NASA Solar System Exploration — ОСНОВЕН ИЗТОЧНИК ЗА ЛУНИ/КОМЕТИ/МИСИИ

> `solarsystem.nasa.gov` вече пренасочва към `science.nasa.gov/solar-system/`

### 9.1 Какво покрива (536+ страници)

| Категория | Страници | URL pattern |
|---|---|---|
| Планети | 8 | `science.nasa.gov/{planet}/` + `/facts/` |
| Джуджета | 5 | `science.nasa.gov/dwarf-planets/{name}/` |
| Слънце | 1 | `science.nasa.gov/sun/` (6+ подстраници) |
| **Луни** | **43** | `science.nasa.gov/{parent}/moons/{name}/` |
| Астероиди | 11 | `science.nasa.gov/solar-system/asteroids/{slug}/` |
| Комети | 15 | `science.nasa.gov/solar-system/comets/{slug}/` |
| Мисии | ~450 | `science.nasa.gov/mission/{slug}/` |
| Региони | 3 | Kuiper Belt, Oort Cloud, Meteors/Meteorites |

### 9.2 Качество на текстовете

- **Titan**: ~1,200-1,500 думи, секции Overview/Facts/Exploring
- **Halley**: ~1,800-2,000 думи — история, метеорни потоци, орбита, следващо завръщане
- **Bennu**: ~2,200-2,500 думи — OSIRIS-REx, състав, произход
- **Cassini** (мисия): Multi-page site — Rings, Titan, Enceladus, Grand Finale

### 9.3 Луни — пълна карта (43 страници)

| Родител | Луни с отделна страница |
|---|---|
| Земя | Moon (25+ подстраници!) |
| Марс | Phobos, Deimos |
| Юпитер | Io, Europa, Ganymede, Callisto |
| Сатурн | Titan, Enceladus, Mimas, Iapetus, Phoebe, Tethys, Telesto, Hyperion, Prometheus, Pandora, Janus, Epimetheus |
| Уран | Miranda, Ariel, Umbriel, Titania, Oberon |
| Нептун | Triton, Despina, Galatea, Halimede, Hippocamp, Laomedeia, Larissa, Naiad, Nereid, Neso, Proteus, Psamathe, Sao, Thalassa |
| Плутон | Charon, Nix, Hydra, Kerberos, Styx |

### 9.4 Комети — 15 страници

1P/Halley, 2P/Encke, 67P/Churyumov-Gerasimenko, Hale-Bopp, Shoemaker-Levy 9, 2I/Borisov, 103P/Hartley, 109P/Swift-Tuttle, 19P/Borrelly, 81P/Wild, 9P/Tempel-1, Siding Spring, ISON, 3I/ATLAS, Oumuamua

### 9.5 Лиценз и достъп

- **Лиценз**: Public domain (US Government)
- **Формат**: HTML prose (r.jina.ai → clean markdown)
- **Няма JSON API** — WordPress REST API връща 404
- `/facts/` страниците имат структурирани числа (radius, mass, orbital params)
- Мисиите са с client-side pagination (~9 страници × 50)

### 9.6 Действие

Скрипт `scripts/fetch-nasa-solarsystem.mjs`:
1. Hardcoded URL списък за 43 луни + 15 комети + 11 астероиди + 8 планети
2. Fetch всяка с r.jina.ai → markdown
3. Parse секции (Overview, Facts, History)
4. Output `public/data/nasa-solarsystem-texts.json`

---

## 10. Пропуснати обекти — GAP анализ

### 10.1 Луни (9 → 43)

**Имаме**: Io, Europa, Ganymede, Titan, Enceladus, Triton, Charon, Phobos, Deimos

**Липсват (с NASA страница)**: Callisto, Mimas, Hyperion, Miranda, Ariel, Umbriel, Titania, Oberon, Iapetus, Phoebe, Tethys, Telesto, Prometheus, Pandora, Janus, Epimetheus, Moon (детайли), Despina, Galatea, Halimede, Hippocamp, Laomedeia, Larissa, Naiad, Nereid, Neso, Proteus, Psamathe, Sao, Thalassa, Nix, Hydra, Kerberos, Styx

### 10.2 Комети (8 → 15)

**Имаме**: Halley, Hale-Bopp, NEOWISE, 67P, Shoemaker-Levy-9, Encke, Borisov, McNaught

**Липсват (с NASA страница)**: 103P/Hartley, 109P/Swift-Tuttle, 19P/Borrelly, 81P/Wild, 9P/Tempel-1, Siding Spring, ISON

### 10.3 Spacecraft (13 → 50+)

**Имаме GLB модели за** (в `public/models/spacecraft/`): ace, apollo-lunar-module, apollo-soyuz, chandra, clementine, dawn, deep-impact, deep-space-1, dscovr, explorer, fermi, freedom-7, friendship-7, galileo, gamma-ray-observatory, gemini, ibex, ingenuity, insight, iss, jwst, kepler, ladee, lro, magellan, mars-global-surveyor, mars-odyssey, maven, messenger, mir, mro, near-shoemaker, opportunity, osiris-rex, perseverance, pioneer-10, roman, rosetta, saturn-v, sdo, skylab, soho, space-shuttle, spitzer, stardust, stereo, swift, tess, ulysses, van-allen-probes, viking-lander, wind, wmap, voyager

**С описание в Кодекса**: Само 13 от тези ~55 модела!

### 10.4 DSO — пълен 0

Нито една мъглявина, галактика или звезден куп. Трябват минимум Messier 110.

### 10.5 Полета с 0% покритие в cosmic-objects.json

- `history` — 0% за всички 85 обекта
- Комети `mythology` — 0 от 8
- Метеори `characteristics` — 1 от 9
- Метеори `science` — 0 от 9

---

## Общ баланс: какво можем да попълним

| Категория | Сега | След Фаза 1 | След Фаза 2-3 | Максимум |
|---|---|---|---|---|
| Екзопланети (описания) | 34 | **750** | 750 | ~1,000 (с Wikipedia) |
| Съзвездия (88) | 27 | **88** (BG+EN) | 88 deep | 88 |
| Звезди (етимология) | 0 | **541** | 541 | 541 |
| Луни (описания) | 9 | 9 | **43** (NASA) | 43+ |
| Комети (описания) | 8 | 8 | **15** (NASA) | 15 |
| DSO (описания) | 0 | 0 | **220** (Messier+Caldwell) | 1,100+ |
| Spacecraft (описания) | 13 | 13 | **55+** (NASA+TheSpaceDevs) | 700+ |
| Лунни/планетарни обекти | 0 | **800** | 9,000+ | 11,000+ |
| APOD статии | 0 | 0 | **~11,000** | 11,000+ |
