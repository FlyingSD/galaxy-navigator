#!/usr/bin/env node
/**
 * Cleans Wikipedia junk from cosmic-objects.json intro texts.
 * Removes: "Вижте също", "Външни препратки", URLs, film/culture sections,
 * trailing references, navigation boilerplate.
 *
 * Usage: node scripts/clean-cosmic-text.mjs
 */

import { readFileSync, writeFileSync } from 'fs';

const INPUT = 'public/data/cosmic-objects.json';

// Patterns that mark "everything after this is junk"
const CUT_MARKERS = [
  /\n\s*Вижте също\b/i,
  /\n\s*Външни препратки\b/i,
  /\n\s*Източници\b/i,
  /\n\s*Бележки\b/i,
  /\n\s*References\b/i,
  /\n\s*See also\b/i,
  /\n\s*External links\b/i,
  /\n\s*Further reading\b/i,
  /\n\s*Notes\b/i,
  /\n\s*Bibliography\b/i,
  /\n\s*Sources\b/i,
];

// Sections to remove entirely (matched as headers)
const JUNK_SECTIONS = [
  /\n\s*(?:Астероидният пояс |В |)в киното\b.*?(?=\n\s*[А-ЯA-Z]|\n\s*$)/gis,
  /\n\s*в културата\b.*?(?=\n\s*[А-ЯA-Z]|\n\s*$)/gis,
  /\n\s*в литературата\b.*?(?=\n\s*[А-ЯA-Z]|\n\s*$)/gis,
  /\n\s*в популярната култура\b.*?(?=\n\s*[А-ЯA-Z]|\n\s*$)/gis,
  /\n\s*In (?:popular culture|film|fiction)\b.*?(?=\n\s*[A-Z]|\n\s*$)/gis,
];

// Line-level patterns to remove
const JUNK_LINES = [
  /^Архив на оригинала.*$/gm,
  /^Посетен на .*$/gm,
  /^Retrieved .*$/gm,
  /^Accessed .*$/gm,
  /https?:\/\/\S+/g,  // bare URLs
  /\[редактиране\]/gi,
  /\[edit\]/gi,
  /\[\d+\]/g,  // reference numbers like [1], [2]
  /\{.*?\}/g,  // template markup
  /^\s*\d+\.\s*\^.*$/gm,  // footnote references "1. ^ ..."
  /^\s*[\^†‡]\s.*$/gm,  // footnote markers
  /Wayback Machine\.?/gi,
];

// Multi-newline collapse
const MULTI_NEWLINE = /\n{3,}/g;
// Trailing whitespace per line
const TRAILING_WS = /[ \t]+$/gm;

function cleanText(text) {
  if (!text) return text;

  let cleaned = text;

  // 1. Cut at first junk marker
  for (const marker of CUT_MARKERS) {
    const match = cleaned.search(marker);
    if (match > 50) { // keep at least 50 chars
      cleaned = cleaned.substring(0, match);
    }
  }

  // 2. Remove junk sections
  for (const pattern of JUNK_SECTIONS) {
    cleaned = cleaned.replace(pattern, '\n');
  }

  // 3. Remove junk lines/patterns
  for (const pattern of JUNK_LINES) {
    cleaned = cleaned.replace(pattern, '');
  }

  // 4. Clean up whitespace
  cleaned = cleaned.replace(TRAILING_WS, '');
  cleaned = cleaned.replace(MULTI_NEWLINE, '\n\n');
  cleaned = cleaned.trim();

  return cleaned;
}

// Process
const data = JSON.parse(readFileSync(INPUT, 'utf8'));
let totalCleaned = 0;
let totalCharsRemoved = 0;

for (const [cat, items] of Object.entries(data)) {
  if (cat === '_meta' || typeof items !== 'object') continue;
  for (const [key, entry] of Object.entries(items)) {
    if (!entry.intro) continue;
    const before = entry.intro.length;
    entry.intro = cleanText(entry.intro);
    const after = entry.intro.length;
    if (before !== after) {
      const removed = before - after;
      totalCharsRemoved += removed;
      totalCleaned++;
      if (removed > 100) {
        console.log(`  ✓ ${cat}/${key}: -${removed} chars (${before}→${after})`);
      }
    }

    // Also clean description if present
    if (entry.description) {
      entry.description = cleanText(entry.description);
    }
  }
}

writeFileSync(INPUT, JSON.stringify(data, null, 2));

console.log(`\n=== Done ===`);
console.log(`Entries cleaned: ${totalCleaned}`);
console.log(`Total chars removed: ${totalCharsRemoved.toLocaleString()}`);
