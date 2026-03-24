#!/usr/bin/env node
/**
 * Render all spacecraft GLB models to PNG thumbnails.
 * Uses headless Three.js (via node + offscreen canvas).
 *
 * Usage: node scripts/render-spacecraft-thumbnails.mjs
 *
 * Output: public/textures/spacecraft/*.png (128x128, transparent bg)
 */

import { readdirSync, existsSync, mkdirSync, writeFileSync } from 'fs';
import { join, basename } from 'path';
import { execFileSync } from 'child_process';

const MODELS_DIR = join(process.cwd(), 'public', 'models', 'spacecraft');
const OUT_DIR = join(process.cwd(), 'public', 'textures', 'spacecraft');
const SIZE = 128;

// We'll use a simple approach: screenshot via puppeteer-like tool
// But since we don't have puppeteer, we'll use a different approach:
// Generate a minimal HTML file that renders each model and captures it

mkdirSync(OUT_DIR, { recursive: true });

const models = readdirSync(MODELS_DIR).filter((f) => f.endsWith('.glb'));
console.log(`Found ${models.length} GLB models`);

// Generate a self-contained HTML that renders a GLB and saves as PNG
const htmlTemplate = (glbPath, modelName) => `
<!DOCTYPE html>
<html>
<head>
  <style>body{margin:0;overflow:hidden;background:transparent}</style>
</head>
<body>
<canvas id="c" width="${SIZE}" height="${SIZE}"></canvas>
<script type="importmap">
{
  "imports": {
    "three": "https://cdn.jsdelivr.net/npm/three@0.183.0/build/three.module.js",
    "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.183.0/examples/jsm/"
  }
}
</script>
<script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
renderer.setSize(${SIZE}, ${SIZE});
renderer.setClearColor(0x000000, 0);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 100);

// Lighting
scene.add(new THREE.AmbientLight(0xffffff, 0.8));
const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
dirLight.position.set(2, 3, 4);
scene.add(dirLight);
const backLight = new THREE.DirectionalLight(0xffffff, 0.4);
backLight.position.set(-2, -1, -3);
scene.add(backLight);

const loader = new GLTFLoader();
const draco = new DRACOLoader();
draco.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.183.0/examples/jsm/libs/draco/');
loader.setDRACOLoader(draco);

loader.load('${glbPath}', (gltf) => {
  const model = gltf.scene;
  scene.add(model);

  // Auto-frame: fit model in view
  const box = new THREE.Box3().setFromObject(model);
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);

  // Center model
  model.position.sub(center);

  // Position camera to see the whole model
  const maxDim = Math.max(size.x, size.y, size.z);
  const dist = maxDim * 2.0;
  camera.position.set(dist * 0.6, dist * 0.4, dist * 0.8);
  camera.lookAt(0, 0, 0);

  // Render
  renderer.render(scene, camera);

  // Export as PNG
  const dataUrl = canvas.toDataURL('image/png');

  // Send to parent (puppeteer) or download
  document.title = 'DONE:' + '${modelName}';
  window.__thumbnailData = dataUrl;
}, undefined, (err) => {
  console.error('Load error:', err);
  document.title = 'ERROR:${modelName}';
});
</script>
</body>
</html>
`;

// Since we can't use puppeteer easily, generate an all-in-one HTML
// that renders ALL models sequentially and downloads them
const allInOneHtml = `
<!DOCTYPE html>
<html>
<head>
  <title>Spacecraft Thumbnail Generator</title>
  <style>
    body { margin: 20px; font-family: monospace; background: #111; color: #0f0; }
    canvas { display: none; }
    .thumb { display: inline-block; margin: 4px; text-align: center; }
    .thumb img { display: block; border: 1px solid #333; background: #222; }
    .thumb span { font-size: 10px; color: #888; }
    #status { margin: 10px 0; }
    button { padding: 10px 20px; font-size: 16px; cursor: pointer; margin: 10px 5px; }
  </style>
</head>
<body>
<h2>Spacecraft Thumbnail Generator (${models.length} models)</h2>
<div id="status">Click "Generate All" to start.</div>
<button id="genBtn">Generate All</button>
<button id="dlBtn" disabled>Download All as ZIP</button>
<div id="gallery"></div>
<canvas id="c" width="${SIZE}" height="${SIZE}"></canvas>

<script type="importmap">
{
  "imports": {
    "three": "/node_modules/three/build/three.module.js",
    "three/addons/": "/node_modules/three/examples/jsm/"
  }
}
</script>
<script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const MODELS = ${JSON.stringify(models.map((f) => ({ name: basename(f, '.glb'), path: '/models/spacecraft/' + f })))};

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setSize(${SIZE}, ${SIZE});
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 1000);

scene.add(new THREE.AmbientLight(0xffffff, 0.8));
const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
dirLight.position.set(2, 3, 4);
scene.add(dirLight);
const backLight = new THREE.DirectionalLight(0xffffff, 0.4);
backLight.position.set(-2, -1, -3);
scene.add(backLight);

const loader = new GLTFLoader();
const draco = new DRACOLoader();
draco.setDecoderPath('/node_modules/three/examples/jsm/libs/draco/');
loader.setDRACOLoader(draco);

const results = new Map(); // name → dataURL
const status = document.getElementById('status');
const gallery = document.getElementById('gallery');
const dlBtn = document.getElementById('dlBtn');

function loadModel(path) {
  return new Promise((resolve, reject) => {
    loader.load(path, resolve, undefined, reject);
  });
}

async function renderModel(model) {
  // Clear scene (keep lights)
  const toRemove = [];
  scene.traverse((child) => {
    if (child.isGroup && child !== scene) toRemove.push(child);
  });
  toRemove.forEach((c) => scene.remove(c));

  const group = model.scene;
  scene.add(group);

  // Auto-frame
  const box = new THREE.Box3().setFromObject(group);
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);

  group.position.sub(center);

  const maxDim = Math.max(size.x, size.y, size.z);
  const dist = maxDim * 2.0;
  camera.position.set(dist * 0.6, dist * 0.4, dist * 0.8);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();

  renderer.render(scene, camera);

  const dataUrl = canvas.toDataURL('image/png');

  // Cleanup
  scene.remove(group);
  group.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
      else child.material.dispose();
    }
  });

  return dataUrl;
}

document.getElementById('genBtn').addEventListener('click', async () => {
  document.getElementById('genBtn').disabled = true;

  for (let i = 0; i < MODELS.length; i++) {
    const m = MODELS[i];
    status.textContent = \`[\${i + 1}/\${MODELS.length}] Rendering \${m.name}...\`;

    try {
      const gltf = await loadModel(m.path);
      const dataUrl = await renderModel(gltf);
      results.set(m.name, dataUrl);

      // Show in gallery
      const div = document.createElement('div');
      div.className = 'thumb';
      const img = document.createElement('img');
      img.src = dataUrl;
      img.width = 64;
      img.height = 64;
      const span = document.createElement('span');
      span.textContent = m.name;
      div.appendChild(img);
      div.appendChild(span);
      gallery.appendChild(div);
    } catch (e) {
      console.error(\`Failed: \${m.name}\`, e);
      status.textContent += ' FAILED';
    }

    // Small delay to let GC run
    await new Promise((r) => setTimeout(r, 50));
  }

  status.textContent = \`Done! \${results.size}/\${MODELS.length} thumbnails generated.\`;
  dlBtn.disabled = false;
});

// Download all as individual files (click each)
dlBtn.addEventListener('click', () => {
  for (const [name, dataUrl] of results) {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = name + '.png';
    a.click();
  }
});
</script>
</body>
</html>
`;

const outHtml = join(process.cwd(), 'public', 'render-thumbnails.html');
writeFileSync(outHtml, allInOneHtml);

console.log(`\nGenerated: ${outHtml}`);
console.log(`\nTo generate thumbnails:`);
console.log(`  1. Make sure dev server is running: npm run dev`);
console.log(`  2. Open: http://localhost:5173/render-thumbnails.html`);
console.log(`  3. Click "Generate All"`);
console.log(`  4. Click "Download All" to save PNGs`);
console.log(`  5. Move PNGs to public/textures/spacecraft/`);
console.log(`  6. Delete public/render-thumbnails.html`);
