/**
 * Black Hole Prototype — gravitational lensing + accretion disk
 * Stripped version: no background texture, no AA, no mouse, reduced steps
 */

const canvas = document.getElementById('canvas') as HTMLCanvasElement;
const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
if (!gl) {
  const msg = document.createElement('p');
  msg.textContent = 'WebGL not supported';
  msg.style.cssText = 'color:white;text-align:center;margin-top:40vh';
  document.body.replaceChildren(msg);
  throw new Error('WebGL not available');
}

const VERT = `
attribute vec2 a_position;
void main() { gl_Position = vec4(a_position, 0.0, 1.0); }`;

const FRAG = `
precision mediump float;
uniform float iTime;
uniform vec2 iResolution;

#define _Speed 0.8
#define _Steps 10.
#define _Size 0.3

float hash(float x) { return fract(sin(x) * 152754.742); }
float hash2(vec2 x) { return hash(x.x + hash(x.y)); }

float value(vec2 p, float f) {
  float bl = hash2(floor(p * f));
  float br = hash2(floor(p * f + vec2(1., 0.)));
  float tl = hash2(floor(p * f + vec2(0., 1.)));
  float tr = hash2(floor(p * f + vec2(1., 1.)));
  vec2 fr = fract(p * f);
  fr = (3. - 2. * fr) * fr * fr;
  float b = mix(bl, br, fr.x);
  float t = mix(tl, tr, fr.x);
  return mix(b, t, fr.y);
}

// Simple starfield background (no texture needed)
vec4 background(vec3 ray) {
  vec2 uv = ray.xy;
  if (abs(ray.x) > 0.5) uv.x = ray.z;
  else if (abs(ray.y) > 0.5) uv.y = ray.z;

  float brightness = value(uv * 3., 100.);
  float color = value(uv * 2., 20.);
  brightness = pow(brightness, 256.) * 100.;
  brightness = clamp(brightness, 0., 1.);
  vec3 stars = brightness * mix(vec3(1., .6, .2), vec3(.2, .6, 1.), color);
  return vec4(stars * 0.8, 1.);
}

vec4 raymarchDisk(vec3 ray, vec3 zeroPos) {
  vec3 position = zeroPos;
  float lengthPos = length(position.xz);
  float dist = min(1., lengthPos * (1. / _Size) * 0.5) * _Size * 0.4 * (1. / _Steps) / abs(ray.y);

  position += dist * _Steps * ray * 0.5;

  vec2 deltaPos;
  deltaPos.x = -zeroPos.z * 0.01 + zeroPos.x;
  deltaPos.y = zeroPos.x * 0.01 + zeroPos.z;
  deltaPos = normalize(deltaPos - zeroPos.xz);

  float parallel = dot(ray.xz, deltaPos);
  parallel /= sqrt(lengthPos);
  parallel *= 0.5;
  float redShift = parallel + 0.3;
  redShift *= redShift;
  redShift = clamp(redShift, 0., 1.);

  float disMix = clamp((lengthPos - _Size * 2.) * (1. / _Size) * 0.24, 0., 1.);
  vec3 insideCol = mix(vec3(1.0, 0.6, 0.15), vec3(0.5, 0.15, 0.02) * 0.3, disMix);
  insideCol *= mix(vec3(0.5, 0.25, 0.1), vec3(1.4, 1.0, 0.6), redShift);
  insideCol *= 1.5;
  redShift += 0.12;
  redShift *= redShift;

  vec4 o = vec4(0.);
  for (float i = 0.; i < _Steps; i++) {
    position -= dist * ray;
    float intensity = clamp(1. - abs((i - 0.8) * (1. / _Steps) * 2.), 0., 1.);
    float lp = length(position.xz);
    float distMult = 1.;
    distMult *= clamp((lp - _Size * 0.75) * (1. / _Size) * 2.5, 0., 1.);
    distMult *= clamp((_Size * 6. - lp) * (1. / _Size) * 0.35, 0., 1.);
    distMult *= distMult;

    float u = lp + iTime * _Size * 0.3 + intensity * _Size * 0.2;
    float rot = mod(iTime * _Speed, 8192.);
    vec2 xy;
    xy.x = -position.z * sin(rot) + position.x * cos(rot);
    xy.y = position.x * sin(rot) + position.z * cos(rot);
    float x = abs(xy.x / xy.y);
    float angle = 0.02 * atan(x);

    float f = 70.;
    float noise = value(vec2(angle, u * (1. / _Size) * 0.05), f);
    noise = noise * 0.66 + 0.33 * value(vec2(angle, u * (1. / _Size) * 0.05), f * 2.);

    float extraWidth = noise * 1. * (1. - clamp(i * (1. / _Steps) * 2. - 1., 0., 1.));
    float alpha = clamp(noise * (intensity + extraWidth) * ((1. / _Size) * 10. + 0.01) * dist * distMult, 0., 1.);

    vec3 col = 2.0 * mix(vec3(0.2, 0.12, 0.06) * insideCol, insideCol, min(1., pow(intensity, 0.7) * 2.5));
    o = clamp(vec4(col * alpha + o.rgb * (1. - alpha), o.a * (1. - alpha) + alpha), vec4(0.), vec4(1.));

    lp *= (1. / _Size);
    o.rgb += redShift * (intensity + 0.5) * (1. / _Steps) * 40. * distMult / (lp * lp);
  }
  o.rgb = clamp(o.rgb - 0.005, 0., 1.);
  return o;
}

void Rotate(inout vec3 v, vec2 a) {
  v.yz = cos(a.y) * v.yz + sin(a.y) * vec2(-1, 1) * v.zy;
  v.xz = cos(a.x) * v.xz + sin(a.x) * vec2(-1, 1) * v.zx;
}

void mainImage(out vec4 colOut, in vec2 fragCoord) {
  // Camera setup — fixed angle, slow orbit
  vec3 ray = normalize(vec3((fragCoord - iResolution.xy * .5) / iResolution.x, 1.));
  vec3 pos = vec3(0., 0.15, -12.0);
  vec2 angle = vec2(iTime * 0.05, 0.18 + 3.14);

  float dist = length(pos);
  Rotate(pos, angle);
  angle.xy -= min(.3 / dist, 3.14) * vec2(1., 0.5);
  Rotate(ray, angle);

  vec4 col = vec4(0.);
  vec4 glow = vec4(0.);
  vec4 outCol = vec4(100.);

  // Ray march — 12 steps × 4 substeps (reduced from 20×6)
  for (int disks = 0; disks < 12; disks++) {
    for (int h = 0; h < 4; h++) {
      float dotpos = dot(pos, pos);
      float invDist = inversesqrt(dotpos);
      float centDist = dotpos * invDist;
      float stepDist = 0.92 * abs(pos.y / ray.y);
      float farLimit = centDist * 0.5;
      float closeLimit = centDist * 0.1 + 0.05 * centDist * centDist * (1. / _Size);
      stepDist = min(stepDist, min(farLimit, closeLimit));

      float invDistSqr = invDist * invDist;
      float bendForce = stepDist * invDistSqr * _Size * 0.625;
      ray = normalize(ray - (bendForce * invDist) * pos);
      pos += stepDist * ray;

      glow += vec4(1.2, 1.1, 1., 1.0) * (0.003 * stepDist * invDistSqr * invDistSqr * clamp(centDist * 2. - 1.2, 0., 1.));
    }

    float dist2 = length(pos);

    if (dist2 < _Size * 0.1) {
      outCol = vec4(col.rgb * col.a + glow.rgb * (1. - col.a), 1.);
      break;
    } else if (dist2 > _Size * 1000.) {
      vec4 bg = background(ray);
      outCol = vec4(col.rgb * col.a + bg.rgb * (1. - col.a) + glow.rgb * (1. - col.a), 1.);
      break;
    } else if (abs(pos.y) <= _Size * 0.002) {
      vec4 diskCol = raymarchDisk(ray, pos);
      pos.y = 0.;
      pos += abs(_Size * 0.001 / ray.y) * ray;
      col = vec4(diskCol.rgb * (1. - col.a) + col.rgb, col.a + diskCol.a * (1. - col.a));
    }
  }

  if (outCol.r == 100.)
    outCol = vec4(col.rgb + glow.rgb * (col.a + glow.a), 1.);

  col = outCol;
  col.rgb = pow(col.rgb, vec3(0.6));
  colOut = col;
}

void main() { mainImage(gl_FragColor, gl_FragCoord.xy); }
`;

function compile(type: number, src: string): WebGLShader | null {
  const s = gl!.createShader(type);
  if (!s) return null;
  gl!.shaderSource(s, src);
  gl!.compileShader(s);
  if (!gl!.getShaderParameter(s, gl!.COMPILE_STATUS)) {
    console.error('Shader error:', gl!.getShaderInfoLog(s));
    gl!.deleteShader(s);
    return null;
  }
  return s;
}

const vs = compile(gl.VERTEX_SHADER, VERT);
const fs = compile(gl.FRAGMENT_SHADER, FRAG);
if (!vs || !fs) throw new Error('Shader compile failed');

const prog = gl.createProgram()!;
gl.attachShader(prog, vs);
gl.attachShader(prog, fs);
gl.linkProgram(prog);
if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
  throw new Error('Link error: ' + gl.getProgramInfoLog(prog));
}
gl.useProgram(prog);

const buf = gl.createBuffer()!;
gl.bindBuffer(gl.ARRAY_BUFFER, buf);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
const aPos = gl.getAttribLocation(prog, 'a_position');
gl.enableVertexAttribArray(aPos);
gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

const uTime = gl.getUniformLocation(prog, 'iTime');
const uRes = gl.getUniformLocation(prog, 'iResolution');

const SCALE = 0.5;

function resize() {
  const w = Math.floor(window.innerWidth * SCALE * devicePixelRatio);
  const h = Math.floor(window.innerHeight * SCALE * devicePixelRatio);
  canvas.width = w;
  canvas.height = h;
  gl!.viewport(0, 0, w, h);
}
resize();
window.addEventListener('resize', resize);

const t0 = performance.now();
function frame() {
  gl!.uniform1f(uTime, (performance.now() - t0) / 1000);
  gl!.uniform2f(uRes, canvas.width, canvas.height);
  gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
