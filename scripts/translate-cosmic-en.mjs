#!/usr/bin/env node
/**
 * Translates all English-only entries in cosmic-objects.json to Bulgarian.
 * Uses MyMemory API (same as wikiService.ts).
 * Translates the EXISTING intro text — no Wikipedia fetch, no wrong articles.
 *
 * Usage: node scripts/translate-cosmic-en.mjs
 */

import { readFileSync, writeFileSync } from 'fs';

const INPUT = 'public/data/cosmic-objects.json';
const CHUNK_SIZE = 450;
const DELAY_MS = 1500; // MyMemory rate limit
const MAX_CHUNKS_PER_ENTRY = 6;

async function translateChunk(text) {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|bg&de=svetlinkicenter@gmail.com`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const data = await res.json();
  const translated = data?.responseData?.translatedText;
  if (!translated) return null;
  // MyMemory quota warning detection
  if (translated.includes('MYMEMORY WARNING') || translated.includes('PLEASE CONTACT')) return null;
  return translated;
}

function splitIntoChunks(text) {
  const chunks = [];
  let remaining = text;
  while (remaining.length > 0) {
    if (remaining.length <= CHUNK_SIZE) {
      chunks.push(remaining);
      break;
    }
    // Find sentence boundary near CHUNK_SIZE
    let cut = remaining.lastIndexOf('. ', CHUNK_SIZE);
    if (cut < CHUNK_SIZE * 0.3) cut = remaining.lastIndexOf(' ', CHUNK_SIZE);
    if (cut < 10) cut = CHUNK_SIZE;
    chunks.push(remaining.substring(0, cut + 1).trim());
    remaining = remaining.substring(cut + 1).trim();
  }
  return chunks.slice(0, MAX_CHUNKS_PER_ENTRY);
}

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function main() {
  const data = JSON.parse(readFileSync(INPUT, 'utf8'));

  // Collect EN entries
  const entries = [];
  for (const [cat, items] of Object.entries(data)) {
    if (cat === '_meta' || typeof items !== 'object') continue;
    for (const [key, entry] of Object.entries(items)) {
      if (entry.lang === 'en' && entry.intro) {
        entries.push({ cat, key, entry });
      }
    }
  }

  console.log(`Translating ${entries.length} EN entries...\n`);

  let translated = 0;
  let failed = 0;
  let quotaHit = false;

  // Skip entries that consistently fail (special characters break MyMemory)
  const SKIP_KEYS = new Set(['new-horizons']);

  for (const { cat, key, entry } of entries) {
    if (quotaHit) break;
    if (SKIP_KEYS.has(key)) {
      console.log(`  ⊘ ${cat}/${key} — skipped (known problem)`);
      continue;
    }

    const chunks = splitIntoChunks(entry.intro);
    const translatedChunks = [];
    let ok = true;

    for (const chunk of chunks) {
      await sleep(DELAY_MS);
      const result = await translateChunk(chunk);
      if (!result) {
        // Check if quota hit vs single entry failure
        await sleep(2000);
        const testRes = await fetch(`https://api.mymemory.translated.net/get?q=test+space&langpair=en|bg&de=svetlinkicenter@gmail.com`);
        const testData = await testRes.json();
        const testText = testData?.responseData?.translatedText ?? '';
        if (testText.includes('MYMEMORY WARNING') || testText.includes('CONTACT')) {
          console.log(`  ✗ ${cat}/${key} — quota exhausted`);
          quotaHit = true;
        } else {
          console.log(`  ✗ ${cat}/${key} — chunk failed, skipping entry`);
        }
        ok = false;
        break;
      }
      translatedChunks.push(result);
    }

    if (ok && translatedChunks.length > 0) {
      entry.intro = translatedChunks.join(' ');
      entry.lang = 'bg';
      translated++;
      console.log(`  ✓ ${cat}/${key} (${chunks.length} chunks)`);
    } else {
      failed++;
    }
  }

  // Save
  writeFileSync(INPUT, JSON.stringify(data, null, 2));

  console.log(`\n=== Done ===`);
  console.log(`Translated: ${translated}`);
  console.log(`Failed: ${failed}`);
  console.log(`Remaining EN: ${entries.length - translated}`);
}

main();
