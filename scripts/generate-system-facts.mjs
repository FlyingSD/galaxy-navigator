/**
 * Generate educational facts from NASA exoplanet data.
 *
 * Reads:  public/data/exoplanets.json
 * Writes: public/data/system-facts.json
 *
 * Usage: node scripts/generate-system-facts.mjs
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const INPUT = resolve(ROOT, 'public/data/exoplanets.json');
const OUTPUT = resolve(ROOT, 'public/data/system-facts.json');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Round to N decimal places */
function round(n, decimals = 1) {
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}

/** Format a number nicely for Bulgarian (e.g. 1234.5 → "1 235") */
function fmt(n, decimals = 0) {
  return Number(n).toLocaleString('bg-BG', {
    maximumFractionDigits: decimals,
    minimumFractionDigits: 0,
  });
}

// ---------------------------------------------------------------------------
// Fact generators
// ---------------------------------------------------------------------------

/** Planet size comparison facts */
function planetSizeFacts(planet) {
  const facts = [];
  const r = planet.radius;
  if (r == null) return facts;

  if (r > 10) {
    facts.push(
      `${planet.name} е газов гигант — ${fmt(round(r, 1), 1)} пъти по-голям от Земята.`
    );
  } else if (r >= 4) {
    facts.push(
      `${planet.name} е голяма планета с радиус ${fmt(round(r, 1), 1)} пъти земния.`
    );
  } else if (r >= 2 && r < 4) {
    facts.push(
      `${planet.name} е мини-Нептун — ${fmt(round(r, 1), 1)} пъти по-голям от Земята.`
    );
  } else if (r >= 1.2 && r < 2) {
    facts.push(
      `${planet.name} е суперземя, ${fmt(round(r, 1), 1)} пъти по-голяма от нашата планета.`
    );
  } else if (r >= 0.8 && r < 1.2) {
    facts.push(
      `${planet.name} е с размер, удивително близък до земния (${fmt(round(r, 2), 2)} земни радиуса).`
    );
  } else if (r < 0.5) {
    facts.push(`${planet.name} е по-малка дори от Марс.`);
  }

  return facts;
}

/** Orbit facts */
function orbitFacts(planet) {
  const facts = [];
  const period = planet.orbitPeriod;
  const sma = planet.orbitRadius;

  if (period != null) {
    if (period < 1) {
      const hours = round(period * 24, 1);
      facts.push(`Една година на ${planet.name} трае едва ${fmt(hours, 1)} часа.`);
    } else if (period < 10) {
      facts.push(
        `Годината на ${planet.name} е по-кратка от ${fmt(round(period, 1), 1)} земни дни.`
      );
    } else if (period > 10000) {
      const years = round(period / 365.25, 1);
      facts.push(`На ${planet.name} са нужни ${fmt(years, 1)} земни години за една обиколка.`);
    }
  }

  if (sma != null) {
    if (sma < 0.02) {
      facts.push(
        `${planet.name} обикаля на невероятните ${fmt(round(sma, 4), 4)} AU от звездата си — почти опира повърхността ѝ.`
      );
    } else if (sma < 0.05) {
      facts.push(
        `${planet.name} е по-близо до звездата си, отколкото Меркурий до Слънцето (${fmt(round(sma, 3), 3)} AU).`
      );
    } else if (sma > 50) {
      facts.push(
        `${planet.name} обикаля на цели ${fmt(round(sma, 1), 1)} AU — по-далеч от Плутон спрямо Слънцето.`
      );
    } else if (sma > 5) {
      facts.push(
        `${planet.name} се намира по-далеч от звездата си, отколкото Юпитер от Слънцето (${fmt(round(sma, 2), 2)} AU).`
      );
    }
  }

  return facts;
}

/** Temperature facts */
function temperatureFacts(planet) {
  const facts = [];
  const t = planet.eqTemp;
  if (t == null) return facts;

  if (t > 2000) {
    facts.push(
      `Температурата на ${planet.name} достига ${fmt(t)} K — достатъчно, за да се изпарят скалите.`
    );
  } else if (t > 1500) {
    facts.push(
      `${planet.name} достига температура от ${fmt(t)} K — достатъчно, за да се разтопи желязо.`
    );
  } else if (t > 700) {
    facts.push(
      `${planet.name} има температура ${fmt(t)} K — по-горещо и от Венера.`
    );
  } else if (t >= 250 && t <= 320) {
    facts.push(
      `${planet.name} има температура ${fmt(t)} K — в диапазона, в който може да съществува течна вода.`
    );
  } else if (t < 100) {
    facts.push(
      `${planet.name} е ледено царство с температура ${fmt(t)} K — по-студена от всяка планета в Слънчевата система.`
    );
  }

  return facts;
}

/** Star facts */
function starFacts(star, systemName) {
  const facts = [];
  if (!star) return facts;

  if (star.temperature != null) {
    if (star.temperature > 10000) {
      const ratio = round(star.temperature / 5778, 1);
      facts.push(
        `Звездата е горещо синьо светило с температура ${fmt(star.temperature)} K — ${fmt(ratio, 1)} пъти по-гореща от Слънцето.`
      );
    } else if (star.temperature < 3500 && star.temperature > 0) {
      facts.push(
        `Звездата е свръхстудено червено джудже с температура от едва ${fmt(star.temperature)} K.`
      );
    } else if (star.temperature >= 3500 && star.temperature < 3700) {
      facts.push(
        `Звездата е хладно червено джудже с температура ${fmt(star.temperature)} K.`
      );
    }
  }

  if (star.radius != null) {
    if (star.radius > 10) {
      facts.push(
        `Звездата е гигант — ${fmt(round(star.radius, 1), 1)} пъти по-голяма от Слънцето.`
      );
    } else if (star.radius < 0.3 && star.radius > 0) {
      facts.push(
        `Звездата е мъничка — едва ${fmt(round(star.radius, 2), 2)} пъти радиуса на Слънцето.`
      );
    }
  }

  if (star.mass != null) {
    if (star.mass > 3) {
      facts.push(
        `Звездата е ${fmt(round(star.mass, 1), 1)} пъти по-масивна от Слънцето.`
      );
    } else if (star.mass < 0.2 && star.mass > 0) {
      facts.push(
        `Масата на звездата е само ${fmt(round(star.mass * 100, 0))}% от слънчевата.`
      );
    }
  }

  if (star.age != null) {
    if (star.age > 10) {
      facts.push(
        `Системата е на ${fmt(round(star.age, 1), 1)} милиарда години — повече от два пъти възрастта на Слънцето.`
      );
    } else if (star.age > 8) {
      facts.push(
        `На ${fmt(round(star.age, 1), 1)} милиарда години, тази система е значително по-стара от Слънцето (4,6 млрд.).`
      );
    } else if (star.age < 1 && star.age > 0) {
      const myr = round(star.age * 1000, 0);
      facts.push(
        `Млада система на едва ${fmt(myr)} милиона години.`
      );
    } else if (star.age >= 4 && star.age <= 5.2) {
      facts.push(
        `Системата е на ${fmt(round(star.age, 1), 1)} милиарда години — приблизително на възрастта на Слънчевата система.`
      );
    }
  }

  return facts;
}

/** System-level facts (multi-planet, compactness, etc.) */
function systemFacts(system) {
  const facts = [];
  const planets = system.planets;
  const n = planets.length;

  if (n >= 7) {
    facts.push(
      `Системата има ${n} известни планети — една от най-богатите на планети системи, откривани някога.`
    );
  } else if (n >= 5) {
    facts.push(
      `С ${n} известни планети, това е една от по-богатите планетни системи.`
    );
  }

  // Multiple habitable planets
  const habCount = planets.filter((p) => p.habitable).length;
  if (habCount >= 2) {
    facts.push(
      `${habCount} планети в тази система може да попадат в обитаемата зона.`
    );
  }

  // Compactness: all planets within a small radius
  const orbits = planets
    .map((p) => p.orbitRadius)
    .filter((o) => o != null);
  if (orbits.length >= 2) {
    const maxOrbit = Math.max(...orbits);
    if (maxOrbit <= 0.5 && n >= 3) {
      facts.push(
        `Всичките ${n} планети обикалят в рамките на ${fmt(round(maxOrbit, 2), 2)} AU — биха се побрали в орбитата на Меркурий.`
      );
    }
  }

  // Orbital period comparison within system
  const periods = planets
    .map((p) => ({ name: p.name, period: p.orbitPeriod }))
    .filter((p) => p.period != null)
    .sort((a, b) => a.period - b.period);
  if (periods.length >= 2) {
    const fastest = periods[0];
    const slowest = periods[periods.length - 1];
    const ratio = slowest.period / fastest.period;
    if (ratio > 100) {
      facts.push(
        `Най-далечната планета ${slowest.name} обикаля ${fmt(round(ratio, 0))} пъти по-бавно от най-близката ${fastest.name}.`
      );
    }
  }

  return facts;
}

/** Discovery facts */
function discoveryFacts(planet) {
  const facts = [];
  if (planet.discoveryYear != null) {
    if (planet.facility) {
      facts.push(`Открита през ${planet.discoveryYear} г. от ${planet.facility}.`);
    }
    // Notable early discoveries
    if (planet.discoveryYear <= 1995) {
      facts.push(
        `${planet.name} е сред първите екзопланети, откривани някога (${planet.discoveryYear} г.).`
      );
    }
  }
  return facts;
}

/** Distance facts */
function distanceFacts(system) {
  const facts = [];
  const d = system.distanceLy;
  if (d == null) return facts;

  if (d < 15) {
    facts.push(
      `Един от най-близките ни звездни съседи — на едва ${fmt(round(d, 1), 1)} светлинни години.`
    );
  } else if (d < 50) {
    facts.push(
      `Сравнително близка система на ${fmt(round(d, 1), 1)} светлинни години от Земята.`
    );
  } else if (d > 10000) {
    facts.push(
      `Невероятно далечна система — на ${fmt(round(d, 0))} светлинни години от нас.`
    );
  } else if (d > 5000) {
    facts.push(
      `Далечна система на ${fmt(round(d, 0))} светлинни години.`
    );
  }

  return facts;
}

// ---------------------------------------------------------------------------
// Tag generators
// ---------------------------------------------------------------------------

function generateTags(system) {
  const tags = [];
  const star = system.star;
  const planets = system.planets;

  if (planets.some((p) => p.habitable)) tags.push('habitable');
  if (planets.length >= 3) tags.push('multi-planet');

  // Hot Jupiter: gas giant (radius > 6 or mass > 100) very close orbit
  if (
    planets.some(
      (p) =>
        (p.radius != null && p.radius > 6 && p.orbitRadius != null && p.orbitRadius < 0.1) ||
        (p.mass != null && p.mass > 100 && p.orbitRadius != null && p.orbitRadius < 0.1)
    )
  ) {
    tags.push('hot-jupiter');
  }

  if (planets.some((p) => p.orbitRadius != null && p.orbitRadius < 0.02)) {
    tags.push('ultra-close');
  }

  if (planets.some((p) => p.radius != null && p.radius >= 1.2 && p.radius < 2)) {
    tags.push('super-earth');
  }

  if (planets.some((p) => p.radius != null && p.radius >= 2 && p.radius < 4)) {
    tags.push('mini-neptune');
  }

  // Compact: all planets within 0.5 AU
  const orbits = planets.map((p) => p.orbitRadius).filter((o) => o != null);
  if (orbits.length >= 2 && Math.max(...orbits) <= 0.5) {
    tags.push('compact');
  }

  if (star?.age != null && star.age > 8) tags.push('ancient');
  if (star?.age != null && star.age > 0 && star.age < 1) tags.push('young');

  if (system.distanceLy != null && system.distanceLy < 50) tags.push('nearby');

  if (star?.temperature != null && star.temperature > 0 && star.temperature < 3700) {
    tags.push('red-dwarf');
  }

  if (star?.radius != null && star.radius > 5) tags.push('giant-star');

  return tags;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function processSystem(system) {
  const allFacts = [];

  // Distance facts (system-level, add first for context)
  allFacts.push(...distanceFacts(system));

  // Star facts
  allFacts.push(...starFacts(system.star, system.name));

  // System-level facts
  allFacts.push(...systemFacts(system));

  // Planet-level facts (limit to avoid too many for planet-rich systems)
  for (const planet of system.planets) {
    allFacts.push(...planetSizeFacts(planet));
    allFacts.push(...orbitFacts(planet));
    allFacts.push(...temperatureFacts(planet));
  }

  // Discovery — only for the first planet to avoid repetition
  if (system.planets.length > 0) {
    allFacts.push(...discoveryFacts(system.planets[0]));
  }

  // Tags
  const tags = generateTags(system);

  // Ensure 2-5 facts: pick most interesting if too many, pad if too few
  let facts = allFacts;
  if (facts.length > 5) {
    // Prioritize: keep first 5 (distance/star are already first, then system, then planets)
    facts = facts.slice(0, 5);
  }

  return { facts, tags };
}

function main() {
  console.log('Reading exoplanets data...');
  const raw = readFileSync(INPUT, 'utf8');
  const systems = JSON.parse(raw);
  console.log(`Loaded ${systems.length} systems.`);

  const output = {};
  let totalFacts = 0;
  let systemsWithFacts = 0;

  for (const system of systems) {
    const { facts, tags } = processSystem(system);
    if (facts.length > 0) {
      systemsWithFacts++;
    }
    totalFacts += facts.length;
    output[system.id] = { facts, tags };
  }

  const result = {
    _meta: {
      generatedAt: new Date().toISOString(),
      totalSystems: systems.length,
      systemsWithFacts,
      totalFacts,
    },
    systems: output,
  };

  const json = JSON.stringify(result);
  writeFileSync(OUTPUT, json, 'utf8');

  const sizeMB = (Buffer.byteLength(json, 'utf8') / 1024 / 1024).toFixed(2);
  console.log(`\nDone!`);
  console.log(`  Total systems:    ${systems.length}`);
  console.log(`  Systems with facts: ${systemsWithFacts}`);
  console.log(`  Total facts:      ${totalFacts}`);
  console.log(`  Output file size: ${sizeMB} MB`);
  console.log(`  Written to: ${OUTPUT}`);

  // Print 3 example systems
  console.log('\n--- Example outputs ---\n');
  const examples = systems.filter((s) => {
    const entry = output[s.id];
    return entry.facts.length >= 3;
  }).slice(0, 3);

  for (const ex of examples) {
    const entry = output[ex.id];
    console.log(`[${ex.id}] ${ex.name} (${entry.facts.length} facts, tags: [${entry.tags.join(', ')}])`);
    for (const f of entry.facts) {
      console.log(`  - ${f}`);
    }
    console.log();
  }
}

main();
