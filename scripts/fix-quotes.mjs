import { readFileSync, writeFileSync } from 'fs';

const file = 'scripts/translations-cosmic.json';
let text = readFileSync(file, 'utf8');

// Replace Bulgarian quotes „ " with « » (safe in JSON)
text = text.replace(/\u201E/g, '\u00AB'); // „ → «
text = text.replace(/\u201C/g, '\u00BB'); // " → »

writeFileSync(file, text);

try {
  const data = JSON.parse(text);
  console.log('JSON is valid! Entries:', Object.keys(data).length);
} catch (e) {
  console.log('Still invalid:', e.message.substring(0, 300));
}
