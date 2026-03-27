/**
 * Web Worker — fetches star binary + builds StarPosition array.
 * Sends back a transferable Float32Array (zero-copy) + string data.
 * Octree is NOT built here — done on main thread after stars arrive.
 */

const FIELDS_PER_STAR = 11;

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

    // Send back — transfer the ArrayBuffer (zero-copy)
    self.postMessage({ floats, starCount, strData }, { transfer: [floats.buffer] });
  } catch (err) {
    self.postMessage({ error: String(err) });
  }
};
