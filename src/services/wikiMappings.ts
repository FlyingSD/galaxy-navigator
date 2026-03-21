// ---------------------------------------------------------------------------
// Wikipedia article title mappings for astronomical objects.
// Maps internal IDs → exact Wikipedia article titles (BG + EN).
// CRITICAL: These must be exact to avoid fetching wrong articles.
// e.g. "Mercury" alone could match the element, not the planet.
// ---------------------------------------------------------------------------

export interface WikiMapping {
  wiki: string;       // English Wikipedia article title
  wikiBg?: string;    // Bulgarian Wikipedia article title (if exists)
}

// ─── Solar System ──────────────────────────────────────────────────────────

export const WIKI_SOLAR_SYSTEM: Record<string, WikiMapping> = {
  sun:      { wiki: 'Sun',                   wikiBg: 'Слънце' },
  mercury:  { wiki: 'Mercury_(planet)',       wikiBg: 'Меркурий_(планета)' },
  venus:    { wiki: 'Venus',                  wikiBg: 'Венера_(планета)' },
  earth:    { wiki: 'Earth',                  wikiBg: 'Земя' },
  moon:     { wiki: 'Moon',                   wikiBg: 'Луна' },
  mars:     { wiki: 'Mars',                   wikiBg: 'Марс_(планета)' },
  jupiter:  { wiki: 'Jupiter',               wikiBg: 'Юпитер_(планета)' },
  saturn:   { wiki: 'Saturn',                wikiBg: 'Сатурн_(планета)' },
  uranus:   { wiki: 'Uranus',                wikiBg: 'Уран_(планета)' },
  neptune:  { wiki: 'Neptune',               wikiBg: 'Нептун_(планета)' },
};

// ─── Dwarf Planets ─────────────────────────────────────────────────────────

export const WIKI_DWARF_PLANETS: Record<string, WikiMapping> = {
  pluto:    { wiki: 'Pluto',                  wikiBg: 'Плутон_(джудже_планета)' },
  ceres:    { wiki: 'Ceres_(dwarf_planet)',   wikiBg: 'Церера_(джудже_планета)' },
  eris:     { wiki: 'Eris_(dwarf_planet)',    wikiBg: 'Ерида_(джудже_планета)' },
  haumea:   { wiki: 'Haumea',                wikiBg: 'Хаумеа' },
  makemake: { wiki: 'Makemake',               wikiBg: 'Макемаке' },
  sedna:    { wiki: 'Sedna_(dwarf_planet)',   wikiBg: '90377_Седна' },
};

// ─── Notable Moons ─────────────────────────────────────────────────────────

export const WIKI_MOONS: Record<string, WikiMapping> = {
  io:        { wiki: 'Io_(moon)',              wikiBg: 'Йо_(спътник)' },
  europa:    { wiki: 'Europa_(moon)',          wikiBg: 'Европа_(спътник)' },
  ganymede:  { wiki: 'Ganymede_(moon)',        wikiBg: 'Ганимед_(спътник)' },
  callisto:  { wiki: 'Callisto_(moon)',        wikiBg: 'Калисто_(спътник)' },
  titan:     { wiki: 'Titan_(moon)',           wikiBg: 'Титан_(спътник)' },
  enceladus: { wiki: 'Enceladus',             wikiBg: 'Енцелад_(спътник)' },
  triton:    { wiki: 'Triton_(moon)',          wikiBg: 'Тритон_(спътник)' },
  charon:    { wiki: 'Charon_(moon)',          wikiBg: 'Харон_(спътник)' },
  phobos:    { wiki: 'Phobos_(moon)',          wikiBg: 'Фобос_(спътник)' },
};

// ─── Constellations (IAU abbreviation → wiki) ──────────────────────────────

export const WIKI_CONSTELLATIONS: Record<string, WikiMapping> = {
  Ari: { wiki: 'Aries_(constellation)',        wikiBg: 'Овен_(съзвездие)' },
  Tau: { wiki: 'Taurus_(constellation)',       wikiBg: 'Телец_(съзвездие)' },
  Gem: { wiki: 'Gemini_(constellation)',       wikiBg: 'Близнаци_(съзвездие)' },
  Cnc: { wiki: 'Cancer_(constellation)',       wikiBg: 'Рак_(съзвездие)' },
  Leo: { wiki: 'Leo_(constellation)',          wikiBg: 'Лъв_(съзвездие)' },
  Vir: { wiki: 'Virgo_(constellation)',        wikiBg: 'Дева_(съзвездие)' },
  Lib: { wiki: 'Libra_(constellation)',        wikiBg: 'Везни_(съзвездие)' },
  Sco: { wiki: 'Scorpius',                    wikiBg: 'Скорпион_(съзвездие)' },
  Sgr: { wiki: 'Sagittarius_(constellation)', wikiBg: 'Стрелец_(съзвездие)' },
  Cap: { wiki: 'Capricornus',                 wikiBg: 'Козирог_(съзвездие)' },
  Aqr: { wiki: 'Aquarius_(constellation)',    wikiBg: 'Водолей_(съзвездие)' },
  Psc: { wiki: 'Pisces_(constellation)',      wikiBg: 'Риби_(съзвездие)' },
  Ori: { wiki: 'Orion_(constellation)',        wikiBg: 'Орион_(съзвездие)' },
  UMa: { wiki: 'Ursa_Major',                  wikiBg: 'Голяма_мечка_(съзвездие)' },
  UMi: { wiki: 'Ursa_Minor',                  wikiBg: 'Малка_мечка' },
  Cas: { wiki: 'Cassiopeia_(constellation)',  wikiBg: 'Касиопея_(съзвездие)' },
  Cyg: { wiki: 'Cygnus_(constellation)',      wikiBg: 'Лебед_(съзвездие)' },
  Aql: { wiki: 'Aquila_(constellation)',      wikiBg: 'Орел_(съзвездие)' },
  Lyr: { wiki: 'Lyra',                        wikiBg: 'Лира_(съзвездие)' },
  And: { wiki: 'Andromeda_(constellation)',   wikiBg: 'Андромеда_(съзвездие)' },
  Per: { wiki: 'Perseus_(constellation)',     wikiBg: 'Персей_(съзвездие)' },
  Peg: { wiki: 'Pegasus_(constellation)',     wikiBg: 'Пегас_(съзвездие)' },
  Dra: { wiki: 'Draco_(constellation)',       wikiBg: 'Дракон_(съзвездие)' },
  Her: { wiki: 'Hercules_(constellation)',    wikiBg: 'Херкулес_(съзвездие)' },
  CMa: { wiki: 'Canis_Major',                 wikiBg: 'Голямо_куче' },
  Cru: { wiki: 'Crux',                        wikiBg: 'Южен_кръст' },
  Cen: { wiki: 'Centaurus',                   wikiBg: 'Кентавър_(съзвездие)' },
  // Extra constellations (not in CONSTELLATION_NAMES_BG)
  Ant: { wiki: 'Antlia',                      wikiBg: 'Въздушна_помпа_(съзвездие)' },
  Aps: { wiki: 'Apus',                        wikiBg: 'Райска_птица_(съзвездие)' },
  Ara: { wiki: 'Ara_(constellation)',          wikiBg: 'Жертвеник_(съзвездие)' },
  CMi: { wiki: 'Canis_Minor',                 wikiBg: 'Малко_куче_(съзвездие)' },
  CVn: { wiki: 'Canes_Venatici',              wikiBg: 'Ловджийски_кучета' },
  Car: { wiki: 'Carina_(constellation)',       wikiBg: 'Кил_(съзвездие)' },
  Cep: { wiki: 'Cepheus_(constellation)',      wikiBg: 'Цефей_(съзвездие)' },
  Cha: { wiki: 'Chamaeleon',                  wikiBg: 'Хамелеон_(съзвездие)' },
  Col: { wiki: 'Columba_(constellation)',      wikiBg: 'Гълъб_(съзвездие)' },
  CrA: { wiki: 'Corona_Australis',            wikiBg: 'Южна_корона' },
  CrB: { wiki: 'Corona_Borealis',             wikiBg: 'Северна_корона' },
  Crv: { wiki: 'Corvus_(constellation)',       wikiBg: 'Гарван_(съзвездие)' },
  Eri: { wiki: 'Eridanus_(constellation)',     wikiBg: 'Еридан_(съзвездие)' },
  Hya: { wiki: 'Hydra_(constellation)',        wikiBg: 'Хидра_(съзвездие)' },
  Lep: { wiki: 'Lepus_(constellation)',        wikiBg: 'Заек_(съзвездие)' },
  Lup: { wiki: 'Lupus_(constellation)',        wikiBg: 'Вълк_(съзвездие)' },
  Mon: { wiki: 'Monoceros',                   wikiBg: 'Еднорог_(съзвездие)' },
  Oph: { wiki: 'Ophiuchus',                   wikiBg: 'Змиеносец' },
  Pup: { wiki: 'Puppis',                      wikiBg: 'Кърма_(съзвездие)' },
  Ser: { wiki: 'Serpens',                      wikiBg: 'Змия_(съзвездие)' },
  Vel: { wiki: 'Vela_(constellation)',         wikiBg: 'Платно_(съзвездие)' },
  Vul: { wiki: 'Vulpecula',                   wikiBg: 'Лисица_(съзвездие)' },
};

// ─── Bright Stars ──────────────────────────────────────────────────────────

export const WIKI_STARS: Record<string, WikiMapping> = {
  'alpha-centauri':  { wiki: 'Alpha_Centauri',              wikiBg: 'Алфа_Центавър' },
  'sirius':          { wiki: 'Sirius',                      wikiBg: 'Сириус' },
  'canopus':         { wiki: 'Canopus',                     wikiBg: 'Канопус' },
  'arcturus':        { wiki: 'Arcturus',                    wikiBg: 'Арктур' },
  'vega':            { wiki: 'Vega',                        wikiBg: 'Вега' },
  'capella':         { wiki: 'Capella',                     wikiBg: 'Капела_(звезда)' },
  'rigel':           { wiki: 'Rigel',                       wikiBg: 'Ригел' },
  'procyon':         { wiki: 'Procyon',                     wikiBg: 'Процион' },
  'achernar':        { wiki: 'Achernar',                    wikiBg: 'Ахернар' },
  'betelgeuse':      { wiki: 'Betelgeuse',                  wikiBg: 'Бетелгейзе' },
  'hadar':           { wiki: 'Hadar_(star)',                wikiBg: 'Хадар' },
  'altair':          { wiki: 'Altair',                      wikiBg: 'Алтаир' },
  'acrux':           { wiki: 'Acrux',                       wikiBg: 'Акрукс' },
  'aldebaran':       { wiki: 'Aldebaran',                   wikiBg: 'Алдебаран' },
  'antares':         { wiki: 'Antares',                     wikiBg: 'Антарес' },
  'spica':           { wiki: 'Spica',                       wikiBg: 'Спика' },
  'pollux':          { wiki: 'Pollux_(star)',               wikiBg: 'Полукс_(звезда)' },
  'fomalhaut':       { wiki: 'Fomalhaut',                   wikiBg: 'Фомалхаут' },
  'deneb':           { wiki: 'Deneb',                       wikiBg: 'Денеб' },
  'mimosa':          { wiki: 'Beta_Crucis',                 wikiBg: 'Мимоза_(звезда)' },
  'regulus':         { wiki: 'Regulus',                     wikiBg: 'Регул' },
  'castor':          { wiki: 'Castor_(star)' },              // НЕ "Castor" — това е бобър!
  'mizar':           { wiki: 'Mizar' },
  'dubhe':           { wiki: 'Dubhe' },
  'merak':           { wiki: 'Merak_(star)' },
  'alioth':          { wiki: 'Alioth' },
  'schedar':         { wiki: 'Schedar' },
  'caph':            { wiki: 'Beta_Cassiopeiae' },
  'navi':            { wiki: 'Gamma_Cassiopeiae' },
  'sadr':            { wiki: 'Sadr_(star)' },
  'albireo':         { wiki: 'Albireo' },
  'shaula':          { wiki: 'Shaula' },
  'adhara':          { wiki: 'Adhara' },
  'wezen':           { wiki: 'Wezen' },
  'sagittarius-a':   { wiki: 'Sagittarius_A*',             wikiBg: 'Стрелец_A*' },
};

// ─── Spacecraft / Missions ─────────────────────────────────────────────────

export const WIKI_MISSIONS: Record<string, WikiMapping> = {
  'iss':                  { wiki: 'International_Space_Station', wikiBg: 'Международна_космическа_станция' },
  'jwst':                 { wiki: 'James_Webb_Space_Telescope',  wikiBg: 'Космически_телескоп_Джеймс_Уеб' },
  'hubble':               { wiki: 'Hubble_Space_Telescope',      wikiBg: 'Космически_телескоп_Хъбъл' },
  'perseverance':         { wiki: 'Perseverance_(rover)',         wikiBg: 'Пърсивиърънс' },
  'ingenuity':            { wiki: 'Ingenuity_(helicopter)',       wikiBg: 'Инджинюити' },
  'juno':                 { wiki: 'Juno_(spacecraft)',            wikiBg: 'Джуно_(сонда)' },
  'cassini':              { wiki: 'Cassini–Huygens',              wikiBg: 'Касини—Хюйгенс' },
  'voyager':              { wiki: 'Voyager_1',                    wikiBg: 'Вояджър_1' },
  'galileo':              { wiki: 'Galileo_(spacecraft)',         wikiBg: 'Галилео_(космически_апарат)' },
  'new-horizons':         { wiki: 'New_Horizons',                 wikiBg: 'Нови_хоризонти' },
  'parker-solar-probe':   { wiki: 'Parker_Solar_Probe',          wikiBg: 'Паркър_(сонда)' },
  'kepler':               { wiki: 'Kepler_space_telescope',      wikiBg: 'Кеплер_(телескоп)' },
  'tess':                 { wiki: 'Transiting_Exoplanet_Survey_Satellite' },
  'dawn':                 { wiki: 'Dawn_(spacecraft)' },
  'messenger':            { wiki: 'MESSENGER' },
  'rosetta':              { wiki: 'Rosetta_(spacecraft)',         wikiBg: 'Розета_(сонда)' },
  'insight':              { wiki: 'InSight' },
  'opportunity':          { wiki: 'Opportunity_(rover)' },
  'curiosity':            { wiki: 'Curiosity_(rover)' },
  'spitzer':              { wiki: 'Spitzer_Space_Telescope' },
  'pioneer-10':           { wiki: 'Pioneer_10',                   wikiBg: 'Пионер_10' },
  'osiris-rex':           { wiki: 'OSIRIS-REx' },
  'maven':                { wiki: 'MAVEN' },
  'soho':                 { wiki: 'Solar_and_Heliospheric_Observatory' },
  'stereo':               { wiki: 'STEREO' },
  'mro':                  { wiki: 'Mars_Reconnaissance_Orbiter' },
  'roman':                { wiki: 'Nancy_Grace_Roman_Space_Telescope' },
  'stardust':             { wiki: 'Stardust_(spacecraft)' },
  'magellan':             { wiki: 'Magellan_(spacecraft)' },
  'viking-lander':        { wiki: 'Viking_1' },
  'skylab':               { wiki: 'Skylab',                       wikiBg: 'Скайлаб' },
};

// ─── Lookup helper ─────────────────────────────────────────────────────────

const ALL_MAPPINGS: Record<string, WikiMapping> = {
  ...WIKI_SOLAR_SYSTEM,
  ...WIKI_DWARF_PLANETS,
  ...WIKI_MOONS,
  ...WIKI_STARS,
  ...WIKI_MISSIONS,
};

/** Find the best Wikipedia article title for an object ID */
export function getWikiTitle(id: string, lang: 'bg' | 'en' = 'bg'): string | null {
  const mapping = ALL_MAPPINGS[id] ?? WIKI_CONSTELLATIONS[id];
  if (!mapping) return null;
  if (lang === 'bg' && mapping.wikiBg) return mapping.wikiBg;
  return mapping.wiki;
}

/** Check if we have a curated mapping for this ID */
export function hasWikiMapping(id: string): boolean {
  return id in ALL_MAPPINGS || id in WIKI_CONSTELLATIONS;
}
