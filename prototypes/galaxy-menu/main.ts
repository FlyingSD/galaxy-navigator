/**
 * Galaxy Menu Prototype — fullscreen shader background
 * Uses raw WebGL for minimal overhead (no R3F, no Three.js scene graph)
 */

import galaxyShader from './galaxy.glsl?raw';

const canvas = document.getElementById('canvas') as HTMLCanvasElement;
const gl = canvas.getContext('webgl2');
if (!gl) {
  const msg = document.createElement('p');
  msg.textContent = 'WebGL 2 not supported';
  msg.style.cssText = 'color:white;text-align:center;margin-top:40vh';
  document.body.replaceChildren(msg);
  throw new Error('WebGL 2 not available');
}

// ── Compile shader ──

function compileShader(type: number, source: string): WebGLShader {
  const shader = gl!.createShader(type)!;
  gl!.shaderSource(shader, source);
  gl!.compileShader(shader);
  if (!gl!.getShaderParameter(shader, gl!.COMPILE_STATUS)) {
    const log = gl!.getShaderInfoLog(shader);
    gl!.deleteShader(shader);
    throw new Error(`Shader compile error: ${log}`);
  }
  return shader;
}

const vertSrc = `#version 300 es
in vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}`;

// Wrap the Shadertoy-style fragment shader
const fragSrc = `#version 300 es
precision mediump float;
uniform float iTime;
uniform vec2 iResolution;
out vec4 outColor;

${galaxyShader}

void main() {
  mainImage(outColor, gl_FragCoord.xy);
}`;

const vertShader = compileShader(gl.VERTEX_SHADER, vertSrc);
const fragShader = compileShader(gl.FRAGMENT_SHADER, fragSrc);

const program = gl.createProgram()!;
gl.attachShader(program, vertShader);
gl.attachShader(program, fragShader);
gl.linkProgram(program);
if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
  throw new Error(`Program link error: ${gl.getProgramInfoLog(program)}`);
}
gl.useProgram(program);

// ── Fullscreen quad ──

const posBuffer = gl.createBuffer()!;
gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);

const aPos = gl.getAttribLocation(program, 'a_position');
gl.enableVertexAttribArray(aPos);
gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

const uTime = gl.getUniformLocation(program, 'iTime');
const uRes = gl.getUniformLocation(program, 'iResolution');

// ── Render at reduced resolution for performance ──

const SCALE = 0.4; // low res — this shader is heavy

function resize() {
  const w = Math.floor(window.innerWidth * SCALE * devicePixelRatio);
  const h = Math.floor(window.innerHeight * SCALE * devicePixelRatio);
  canvas.width = w;
  canvas.height = h;
  gl!.viewport(0, 0, w, h);
}
resize();
window.addEventListener('resize', resize);

// ── Animation loop ──

const startTime = performance.now();

function frame() {
  const t = (performance.now() - startTime) / 1000;
  gl!.uniform1f(uTime, t);
  gl!.uniform2f(uRes, canvas.width, canvas.height);
  gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
