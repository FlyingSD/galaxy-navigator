#!/usr/bin/env node
// Applies Bulgarian translations to English-only objects in JSON data files.
// Replaces the intro field and sets lang to 'bg'.
//
// Usage: node scripts/apply-translations.mjs <data-file> <translations-file>
// Example: node scripts/apply-translations.mjs public/data/cosmic-objects.json scripts/translations-cosmic.json

import { readFileSync, writeFileSync } from 'fs';

const [dataFile, translationsFile] = process.argv.slice(2);

if (!dataFile || !translationsFile) {
  console.error('Usage: node apply-translations.mjs <data-file> <translations-file>');
  process.exit(1);
}

const data = JSON.parse(readFileSync(dataFile, 'utf8'));
const translations = JSON.parse(readFileSync(translationsFile, 'utf8'));

let applied = 0;
let notFound = 0;

for (const [key, bgIntro] of Object.entries(translations)) {
  const [cat, id] = key.split('/');
  if (data[cat]?.[id]) {
    data[cat][id].intro = bgIntro;
    data[cat][id].lang = 'bg';
    applied++;
  } else {
    console.log(`  ✗ Not found: ${key}`);
    notFound++;
  }
}

writeFileSync(dataFile, JSON.stringify(data, null, 2));

// Count final stats
let totalBg = 0;
let totalEn = 0;
for (const [cat, objects] of Object.entries(data)) {
  if (cat === '_meta') continue;
  for (const obj of Object.values(objects)) {
    if (obj.lang === 'bg') totalBg++;
    else if (obj.lang === 'en') totalEn++;
  }
}

console.log(`\nApplied: ${applied} translations`);
console.log(`Not found: ${notFound}`);
console.log(`Final: ${totalBg} bg / ${totalEn} en`);
