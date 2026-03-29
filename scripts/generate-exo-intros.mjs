#!/usr/bin/env node
/**
 * Generate Bulgarian intro paragraphs for exoplanet systems missing from educational-content.json.
 * Uses NASA data (exoplanets.json) to create templated but informative descriptions.
 */
import { readFileSync, writeFileSync } from 'fs';

const exoplanets = JSON.parse(readFileSync('public/data/exoplanets.json', 'utf8'));
const edu = JSON.parse(readFileSync('public/data/educational-content.json', 'utf8'));

const existing = new Set(Object.keys(edu.exoplanets ?? {}));

// Spectral type description in BG
function spectralDesc(temp) {
  if (!temp) return null;
  if (temp > 30000) return 'гореща синя звезда';
  if (temp > 10000) return 'бяло-синя звезда';
  if (temp > 7500) return 'бяла звезда';
  if (temp > 6000) return 'жълто-бяла звезда';
  if (temp > 5200) return 'жълта звезда, подобна на Слънцето';
  if (temp > 3700) return 'оранжев джудже';
  if (temp > 2400) return 'червено джудже';
  return 'ултрахладна звезда';
}

// Planet type by mass (Earth masses)
function planetType(mass) {
  if (mass == null) return 'планета';
  if (mass < 0.5) return 'субземя';
  if (mass < 2) return 'земеподобна планета';
  if (mass < 10) return 'суперземя';
  if (mass < 50) return 'мини-Нептун';
  if (mass < 200) return 'ледeн гигант';
  if (mass < 5000) return 'газов гигант';
  return 'масивен газов гигант';
}

// Habitable zone description
function habitableDesc(planets) {
  const hab = planets.filter(p => p.habitable);
  if (hab.length === 0) return '';
  if (hab.length === 1) return ` ${hab[0].name} се намира в обитаемата зона, където условията може да позволяват наличие на течна вода.`;
  return ` ${hab.length} от планетите се намират в обитаемата зона, където условията може да позволяват наличие на течна вода.`;
}

// Distance description
function distanceDesc(distLy) {
  if (!distLy) return '';
  if (distLy < 20) return `Това е една от най-близките звездни системи с планети, на едва ${distLy.toFixed(1)} светлинни години от нас.`;
  if (distLy < 100) return `Системата се намира на ${distLy.toFixed(1)} светлинни години от Земята.`;
  if (distLy < 1000) return `Системата е на ${Math.round(distLy)} светлинни години от нас.`;
  return `Системата е на ${Math.round(distLy).toLocaleString('bg')} светлинни години от Земята.`;
}

// Build intro
function generateIntro(sys) {
  const name = sys.name;
  const planets = sys.planets ?? [];
  const pCount = planets.length;
  const starTemp = sys.star?.temperature;
  const starDesc = spectralDesc(starTemp);

  let intro = `${name} е звездна система`;
  if (starDesc) intro += `, чиято централна звезда е ${starDesc}`;

  if (pCount === 1) {
    const p = planets[0];
    const pType = planetType(p.mass);
    intro += `. Около нея обикаля една известна ${pType}`;
    if (p.orbitPeriod) {
      if (p.orbitPeriod < 1) intro += ` с орбитален период от ${(p.orbitPeriod * 24).toFixed(1)} часа`;
      else if (p.orbitPeriod < 365) intro += ` с орбитален период от ${p.orbitPeriod.toFixed(1)} дни`;
      else intro += ` с орбитален период от ${(p.orbitPeriod / 365.25).toFixed(1)} години`;
    }
    intro += '.';
  } else {
    intro += `. Около нея обикалят ${pCount} известни планети`;
    // Mention largest and smallest
    const sorted = [...planets].sort((a, b) => (b.mass ?? 0) - (a.mass ?? 0));
    const largest = sorted[0];
    const smallest = sorted[sorted.length - 1];
    if (largest.mass && smallest.mass && largest.mass > smallest.mass * 5) {
      intro += ` — от ${planetType(smallest.mass)} до ${planetType(largest.mass)}`;
    }
    intro += '.';
  }

  // Distance
  const dist = distanceDesc(sys.distanceLy);
  if (dist) intro += ' ' + dist;

  // Habitable
  intro += habitableDesc(planets);

  return intro;
}

// Generate characteristics
function generateCharacteristics(sys) {
  const lines = [];
  if (sys.star?.temperature) lines.push(`Температура на звездата: ${Math.round(sys.star.temperature)} K`);
  if (sys.star?.mass) lines.push(`Маса на звездата: ${sys.star.mass.toFixed(2)} слънчеви маси`);
  if (sys.star?.radius) lines.push(`Радиус на звездата: ${sys.star.radius.toFixed(2)} слънчеви радиуса`);
  if (sys.distanceLy) lines.push(`Разстояние: ${sys.distanceLy < 100 ? sys.distanceLy.toFixed(1) : Math.round(sys.distanceLy)} светлинни години`);
  lines.push(`Брой планети: ${sys.planets?.length ?? 0}`);
  return lines.join('\n');
}

// Run
let generated = 0;
for (const sys of exoplanets) {
  if (existing.has(sys.id)) continue;

  const intro = generateIntro(sys);
  const characteristics = generateCharacteristics(sys);

  edu.exoplanets[sys.id] = {
    id: sys.id,
    intro,
    characteristics,
    lang: 'bg',
  };
  generated++;
}

// Also fix 7 missing constellations
const MISSING_CONSTELLATIONS = {
  CVn: { name: 'Ловджийски кучета', intro: 'Ловджийските кучета (Canes Venatici) е малко съзвездие на северното полукълбо, въведено от Ян Хевелий през 1687 г. То представя двете ловджийски кучета Астерион и Хара, водени от Воловар (Boötes) в преследване на Голямата мечка. Съзвездието съдържа спиралната галактика Водовъртеж (M51), една от най-известните галактики на небето, както и ярката звезда Кор Кароли.' },
  CMi: { name: 'Малко куче', intro: 'Малкото куче (Canis Minor) е малко съзвездие на небесния екватор, едно от 48-те съзвездия, описани от Птолемей. Най-ярката му звезда е Процион — осмата най-ярка звезда на нощното небе и една от най-близките до Слънцето на 11,5 светлинни години. В гръцката митология Малкото куче представлява един от кучетата на ловеца Орион.' },
  Com: { name: 'Косата на Береника', intro: 'Косата на Береника (Coma Berenices) е съзвездие на северното полукълбо, наречено на кралица Береника II от Египет, която според легендата отрязала косата си като дар на боговете. Съзвездието е дом на звездния куп Coma (Mel 111) и на множество далечни галактики, включително северния полюс на галактиката Млечен път.' },
  CrA: { name: 'Южна корона', intro: 'Южната корона (Corona Australis) е малко съзвездие в южното полукълбо, едно от 48-те на Птолемей. Въпреки малкия си размер, то е забележително с молекулярния облак Corona Australis — един от най-близките региони на активно звездообразуване на около 430 светлинни години от Земята.' },
  CrB: { name: 'Северна корона', intro: 'Северната корона (Corona Borealis) е малко, но разпознаваемо съзвездие в северното полукълбо, оформено като полукръг от звезди. В гръцката митология представлява короната на Ариадна, подарена от Дионис. Най-ярката му звезда е Алфека (Gemma). Съзвездието съдържа и T CrB — рекурентна нова, която избухва на всеки ~80 години.' },
  LMi: { name: 'Малък лъв', intro: 'Малкият лъв (Leo Minor) е слабо съзвездие на северното полукълбо, въведено от Ян Хевелий през 1687 г. То се намира между по-ярките съзвездия Голяма мечка и Лъв. Съзвездието не съдържа звезди с означение Алфа — единствената му по-ярка звезда е 46 LMi (Praecipua) с магнитуд 3,8.' },
  Ser: { name: 'Змия', intro: 'Змията (Serpens) е единственото съзвездие, разделено на две части: Serpens Caput (главата) и Serpens Cauda (опашката), разделени от съзвездието Змиеносец. В него се намира Орловата мъглявина (M16) с прочутите „Стълбове на сътворението", заснети от Хъбъл. Звездата Унуккалхай (Alpha Serpentis) е най-ярката в съзвездието.' },
};

for (const [abbr, data] of Object.entries(MISSING_CONSTELLATIONS)) {
  if (!edu.constellations[abbr]) {
    edu.constellations[abbr] = {
      id: abbr,
      intro: data.intro,
      lang: 'bg',
    };
  }
}

// Update meta
edu._meta.totalObjects = Object.keys(edu.solarSystem).length + Object.keys(edu.constellations).length + Object.keys(edu.stars).length + Object.keys(edu.exoplanets).length + Object.keys(edu.concepts).length;

writeFileSync('public/data/educational-content.json', JSON.stringify(edu, null, 2), 'utf8');
console.log(`Generated ${generated} exoplanet intros`);
console.log(`Added ${Object.keys(MISSING_CONSTELLATIONS).length} missing constellations`);
console.log(`Total edu objects: ${edu._meta.totalObjects}`);
