/**
 * Procedural nebula cubemap generator using offscreen WebGL.
 * Ported from wwwtyro/space-3d (Unlicense — public domain).
 *
 * Creates 6 cubemap face textures with layered procedural nebulae
 * using 4D Perlin noise with domain warping (6 octaves).
 */

import * as THREE from 'three';

import nebulaFragSource from '../shaders/spaceSkyboxNebula.frag.glsl';
import nebulaVertSource from '../shaders/spaceSkyboxNebula.vert.glsl';

// ---- Seeded hash (same as space-3d) ----

function hashcode(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash += (i + 1) * str.charCodeAt(i);
  }
  return hash;
}

// ---- Simple seeded PRNG (Mulberry32) ----

function mulberry32(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- Nebula parameters ----

interface NebulaParams {
  scale: number;
  color: [number, number, number];
  intensity: number;
  falloff: number;
  offset: [number, number, number];
}

function generateNebulaParams(seed: string): NebulaParams[] {
  const rand = mulberry32(hashcode(seed) + 2000);
  const params: NebulaParams[] = [];

  // Generate 1-5 nebulae (probabilistic, matching space-3d logic)
  for (let i = 0; i < 5; i++) {
    params.push({
      scale: rand() * 0.5 + 0.25,
      color: [rand(), rand(), rand()],
      intensity: rand() * 0.2 + 0.9,
      falloff: rand() * 3.0 + 3.0,
      offset: [rand() * 2000 - 1000, rand() * 2000 - 1000, rand() * 2000 - 1000],
    });
    if (rand() < 0.5) break;
  }

  return params;
}

// ---- WebGL helpers ----

function createShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Failed to create WebGL shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) ?? 'unknown error';
    gl.deleteShader(shader);
    throw new Error(`Shader compile error: ${log}`);
  }
  return shader;
}

function createProgram(gl: WebGLRenderingContext, vertSrc: string, fragSrc: string): WebGLProgram {
  const vert = createShader(gl, gl.VERTEX_SHADER, vertSrc);
  const frag = createShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  const program = gl.createProgram();
  if (!program) throw new Error('Failed to create WebGL program');
  gl.attachShader(program, vert);
  gl.attachShader(program, frag);
  gl.bindAttribLocation(program, 0, 'aPosition');
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program) ?? 'unknown error';
    gl.deleteProgram(program);
    throw new Error(`Program link error: ${log}`);
  }
  // Shaders can be detached after linking
  gl.detachShader(program, vert);
  gl.detachShader(program, frag);
  gl.deleteShader(vert);
  gl.deleteShader(frag);
  return program;
}

// ---- Box geometry (cube faces for cubemap rendering) ----

// prettier-ignore
const BOX_VERTICES = new Float32Array([
  // -Z face
  -1,-1,-1,  1,-1,-1,  1, 1,-1,  -1,-1,-1,  1, 1,-1,  -1, 1,-1,
  // +Z face
   1,-1, 1, -1,-1, 1, -1, 1, 1,   1,-1, 1, -1, 1, 1,   1, 1, 1,
  // +X face
   1,-1,-1,  1,-1, 1,  1, 1, 1,   1,-1,-1,  1, 1, 1,   1, 1,-1,
  // -X face
  -1,-1, 1, -1,-1,-1, -1, 1,-1,  -1,-1, 1, -1, 1,-1,  -1, 1, 1,
  // +Y face
  -1, 1,-1,  1, 1,-1,  1, 1, 1,  -1, 1,-1,  1, 1, 1,  -1, 1, 1,
  // -Y face
  -1,-1, 1,  1,-1, 1,  1,-1,-1,  -1,-1, 1,  1,-1,-1,  -1,-1,-1,
]);

// ---- Cubemap face directions (lookAt targets and up vectors) ----

interface FaceDir {
  target: [number, number, number];
  up: [number, number, number];
}

// Three.js CubeTexture face order: +X, -X, +Y, -Y, +Z, -Z
const CUBE_FACES: FaceDir[] = [
  { target: [1, 0, 0], up: [0, -1, 0] }, // +X (right)
  { target: [-1, 0, 0], up: [0, -1, 0] }, // -X (left)
  { target: [0, 1, 0], up: [0, 0, 1] }, // +Y (top)
  { target: [0, -1, 0], up: [0, 0, -1] }, // -Y (bottom)
  { target: [0, 0, 1], up: [0, -1, 0] }, // +Z (front)
  { target: [0, 0, -1], up: [0, -1, 0] }, // -Z (back)
];

// ---- Matrix math (minimal, no gl-matrix dependency) ----

type Mat4 = Float32Array;

function mat4Identity(): Mat4 {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}

function mat4Perspective(fovY: number, aspect: number, near: number, far: number): Mat4 {
  const m = new Float32Array(16);
  const f = 1.0 / Math.tan(fovY / 2);
  const nf = 1 / (near - far);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = (far + near) * nf;
  m[11] = -1;
  m[14] = 2 * far * near * nf;
  return m;
}

function mat4LookAt(
  eye: [number, number, number],
  target: [number, number, number],
  up: [number, number, number],
): Mat4 {
  const m = new Float32Array(16);
  // Forward
  let fx = eye[0] - target[0];
  let fy = eye[1] - target[1];
  let fz = eye[2] - target[2];
  let len = Math.sqrt(fx * fx + fy * fy + fz * fz);
  if (len > 0) {
    fx /= len;
    fy /= len;
    fz /= len;
  }
  // Right = up x forward
  let rx = up[1] * fz - up[2] * fy;
  let ry = up[2] * fx - up[0] * fz;
  let rz = up[0] * fy - up[1] * fx;
  len = Math.sqrt(rx * rx + ry * ry + rz * rz);
  if (len > 0) {
    rx /= len;
    ry /= len;
    rz /= len;
  }
  // True up = forward x right
  const ux = fy * rz - fz * ry;
  const uy = fz * rx - fx * rz;
  const uz = fx * ry - fy * rx;

  m[0] = rx;
  m[1] = ux;
  m[2] = fx;
  m[4] = ry;
  m[5] = uy;
  m[6] = fy;
  m[8] = rz;
  m[9] = uz;
  m[10] = fz;
  m[12] = -(rx * eye[0] + ry * eye[1] + rz * eye[2]);
  m[13] = -(ux * eye[0] + uy * eye[1] + uz * eye[2]);
  m[14] = -(fx * eye[0] + fy * eye[1] + fz * eye[2]);
  m[15] = 1;
  return m;
}

// ---- Main generator ----

/**
 * Generate a procedural nebula cubemap using an offscreen WebGL canvas.
 * Returns a THREE.CubeTexture with 6 faces.
 *
 * @param seed - Deterministic seed string for nebula generation
 * @param resolution - Per-face resolution in pixels (default 512, max 1024)
 */
export function generateSpaceSkybox(seed: string, resolution = 512): THREE.CubeTexture {
  // Clamp resolution to project max (1K)
  const res = Math.min(1024, Math.max(64, resolution));

  // Create offscreen canvas and WebGL context
  const canvas = document.createElement('canvas');
  canvas.width = res;
  canvas.height = res;

  const gl = canvas.getContext('webgl', {
    alpha: false,
    depth: false,
    stencil: false,
    antialias: false,
    preserveDrawingBuffer: true,
    powerPreference: 'low-power',
  });
  if (!gl) throw new Error('Failed to create offscreen WebGL context for skybox generation');

  // Enable blending for layered nebulae
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);

  // Compile shader program
  const program = createProgram(gl, nebulaVertSource, nebulaFragSource);

  // Upload box geometry
  const posBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, BOX_VERTICES, gl.STATIC_DRAW);

  const aPosition = gl.getAttribLocation(program, 'aPosition');
  gl.enableVertexAttribArray(aPosition);
  gl.vertexAttribPointer(aPosition, 3, gl.FLOAT, false, 0, 0);

  // Get uniform locations
  gl.useProgram(program);
  const uModel = gl.getUniformLocation(program, 'uModel');
  const uView = gl.getUniformLocation(program, 'uView');
  const uProjection = gl.getUniformLocation(program, 'uProjection');
  const uColor = gl.getUniformLocation(program, 'uColor');
  const uOffset = gl.getUniformLocation(program, 'uOffset');
  const uScale = gl.getUniformLocation(program, 'uScale');
  const uIntensity = gl.getUniformLocation(program, 'uIntensity');
  const uFalloff = gl.getUniformLocation(program, 'uFalloff');

  // Projection: 90 degree FOV for cubemap face
  const projection = mat4Perspective(Math.PI / 2, 1.0, 0.1, 256);
  const model = mat4Identity();

  // Generate nebula parameters from seed
  const nebulaParams = generateNebulaParams(seed);

  // Render 6 cubemap faces
  const faceImages: HTMLCanvasElement[] = [];

  for (let faceIdx = 0; faceIdx < 6; faceIdx++) {
    const face = CUBE_FACES[faceIdx];
    const view = mat4LookAt([0, 0, 0], face.target, face.up);

    // Clear to black
    gl.viewport(0, 0, res, res);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);

    // Render each nebula layer with additive-ish blending
    for (const nebula of nebulaParams) {
      gl.uniformMatrix4fv(uModel, false, model);
      gl.uniformMatrix4fv(uView, false, view);
      gl.uniformMatrix4fv(uProjection, false, projection);
      gl.uniform3fv(uColor, nebula.color);
      gl.uniform3fv(uOffset, nebula.offset);
      gl.uniform1f(uScale, nebula.scale);
      gl.uniform1f(uIntensity, nebula.intensity);
      gl.uniform1f(uFalloff, nebula.falloff);

      gl.drawArrays(gl.TRIANGLES, 0, BOX_VERTICES.length / 3);
    }

    // Copy rendered face to a 2D canvas
    const faceCanvas = document.createElement('canvas');
    faceCanvas.width = res;
    faceCanvas.height = res;
    const ctx = faceCanvas.getContext('2d');
    if (!ctx) throw new Error('Failed to create 2D context for cubemap face');
    ctx.drawImage(canvas, 0, 0);
    faceImages.push(faceCanvas);
  }

  // Clean up offscreen WebGL resources
  gl.deleteBuffer(posBuffer);
  gl.deleteProgram(program);
  const loseCtx = gl.getExtension('WEBGL_lose_context');
  if (loseCtx) loseCtx.loseContext();

  // Create THREE.CubeTexture from the 6 face canvases.
  // CubeTexture internally accepts CanvasImageSource[] but the TS type
  // is narrower, so we cast through unknown to avoid `any`.
  const cubeTexture = new THREE.CubeTexture(
    faceImages as unknown as ConstructorParameters<typeof THREE.CubeTexture>[0],
  );
  cubeTexture.colorSpace = THREE.SRGBColorSpace;
  cubeTexture.needsUpdate = true;

  return cubeTexture;
}
