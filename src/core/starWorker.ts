/**
 * Web Worker — fetches star binary, computes GPU-ready arrays (positions,
 * colors, absMags) off the main thread, then sends everything back via
 * transferable ArrayBuffers (zero-copy).
 *
 * BV→RGB color conversion happens HERE — not on the main thread.
 * This saves ~80-150ms of synchronous work in Starfield.tsx.
 */

import { bvToTemperature } from '../lib/stellarPhysics';
import { getRgbFromTemperature } from '../lib/specrend';

const FIELDS_PER_STAR = 11;
// Field offsets in the interleaved float array:
// 0=x, 1=y, 2=z, 3=bv, 4=mag, 5=absMag, 6=size, 7=hr, 8=hd, 9=flags, 10=(reserved)

self.onmessage = async () => {
  try {
    // Fetch binary + strings in parallel
    const [binResponse, strResponse] = await Promise.all([
      fetch('/data/hyg_stars.bin'),
      fetch('/data/hyg_stars_strings.json'),
    ]);

    if (!binResponse.ok || !strResponse.ok) {
      self.postMessage({
        error: `fetch failed: bin=${binResponse.status} str=${strResponse.status}`,
      });
      return;
    }

    const binBuffer = await binResponse.arrayBuffer();
    const strData = (await strResponse.json()) as {
      names: Record<string, string>;
      constell: Record<string, string>;
    };

    const starCount = new Uint32Array(binBuffer, 0, 1)[0];
    const floats = new Float32Array(binBuffer, 4, starCount * FIELDS_PER_STAR);

    // ── Build GPU-ready arrays (off main thread) ──
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const absMags = new Float32Array(starCount);

    for (let i = 0; i < starCount; i++) {
      const o = i * FIELDS_PER_STAR;

      // Positions (x, y, z)
      positions[i * 3] = floats[o];
      positions[i * 3 + 1] = floats[o + 1];
      positions[i * 3 + 2] = floats[o + 2];

      // BV → temperature → CIE XYZ → RGB (the heavy computation)
      const temp = bvToTemperature(floats[o + 3]);
      const [r, g, b] = getRgbFromTemperature(temp);
      colors[i * 3] = r;
      colors[i * 3 + 1] = g;
      colors[i * 3 + 2] = b;

      // Absolute magnitude (for shader brightness)
      absMags[i] = floats[o + 5];
    }

    // Send back — transfer all ArrayBuffers (zero-copy)
    self.postMessage(
      { floats, starCount, strData, positions, colors, absMags },
      { transfer: [floats.buffer, positions.buffer, colors.buffer, absMags.buffer] },
    );
  } catch (err) {
    self.postMessage({ error: String(err) });
  }
};
