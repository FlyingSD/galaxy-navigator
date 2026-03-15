import { readFileSync, writeFileSync } from 'fs';

const file = 'scripts/translations-extra-dso-exo.json';
let text = readFileSync(file, 'utf8');

const fixes = [
  ['andromeda-galaxy', 'andromeda_galaxy'],
  ['orion-nebula', 'orion_nebula'],
  ['crab-nebula', 'crab_nebula'],
  ['eagle-nebula', 'eagle_nebula'],
  ['ring-nebula', 'ring_nebula'],
  ['whirlpool-galaxy', 'whirlpool_galaxy'],
  ['triangulum-galaxy', 'triangulum_galaxy'],
  ['omega-centauri', 'omega_centauri'],
  ['47-tucanae', '47_tucanae'],
  ['messier-13', 'messier_13'],
  ['lagoon-nebula', 'lagoon_nebula'],
  ['horsehead-nebula', 'horsehead_nebula'],
  ['carina-nebula', 'carina_nebula'],
  ['pillars-of-creation', 'pillars_of_creation'],
  ['sombrero-galaxy', 'sombrero_galaxy'],
  ['sculptor-galaxy', 'ngc_253'],
  ['large-magellanic-cloud', 'large_magellanic_cloud'],
  ['small-magellanic-cloud', 'small_magellanic_cloud'],
  ['sagittarius-a-star', 'sagittarius_a'],
  ['kepler-186f', 'kepler_186f'],
  ['hat-p-7b', 'hat_p_7b'],
  ['wasp-17b', 'wasp_17b'],
  ['gj-3470-b', 'gj_3470_b'],
];

for (const [from, to] of fixes) {
  text = text.replaceAll(`/${from}"`, `/${to}"`);
}

writeFileSync(file, text);
JSON.parse(text);
console.log('Fixed and valid!');
