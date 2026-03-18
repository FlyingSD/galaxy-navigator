// Gas giant / sub-Neptune — mesh-based adaptation of standalone renderer
// Original: Cosmos Journeyer (AGPL-3.0), 4D simplex noise bands
// Sudarsky classification colors + thermal glow for hot Jupiters

precision highp float;

varying vec3 vPositionW;
varying vec3 vNormalW;
varying vec3 vUnitSamplePoint;

uniform vec3 u_starPosition;
uniform vec3 u_starColor;    // sun/star color

uniform float u_time;
uniform float u_rotOff;      // rotation offset
uniform float u_seed;        // deterministic seed → 4th dimension of noise

uniform vec3 u_color1;       // band color 1 (zone)
uniform vec3 u_color2;       // band color 2 (belt)
uniform vec3 u_color3;       // band color 3 (contrast)
uniform float u_colorSharpness; // band edge sharpness

// Thermal glow (hot Jupiters)
uniform float u_thermalStr;
uniform vec3 u_thermalColor;

// Atmosphere
uniform float u_atmosDens;
uniform vec3 u_atmosColor;

#define RS 0.08
#define PI 3.14159265358979

// === 4D Simplex noise (exact copy from standalone / CJ) ===
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
float mod289f(float x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 perm(vec4 x) { return mod289(((x * 34.0) + 10.0) * x); }
float permf(float x) { return mod289f(((x * 34.0) + 10.0) * x); }
vec4 tIS(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
float tISf(float r) { return 1.79284291400159 - 0.85373472095314 * r; }

vec4 grad4(float j, vec4 ip) {
  const vec4 o = vec4(1, 1, 1, -1);
  vec4 p, s;
  p.xyz = floor(fract(vec3(j) * ip.xyz) * 7.0) * ip.z - 1.0;
  p.w = 1.5 - dot(abs(p.xyz), o.xyz);
  s = vec4(lessThan(p, vec4(0)));
  p.xyz = p.xyz + (s.xyz * 2.0 - 1.0) * s.www;
  return p;
}

#define F4 0.309016994374947451

float sn4(vec4 v) {
  const vec4 C = vec4(0.138196601125011, 0.276393202250021, 0.414589803375032, -0.447213595499958);
  vec4 i = floor(v + dot(v, vec4(F4)));
  vec4 x0 = v - i + dot(i, C.xxxx);
  vec4 i0;
  vec3 isX = step(x0.yzw, x0.xxx);
  vec3 isYZ = step(x0.zww, x0.yyz);
  i0.x = isX.x + isX.y + isX.z;
  i0.yzw = 1.0 - isX;
  i0.y += isYZ.x + isYZ.y;
  i0.zw += 1.0 - isYZ.xy;
  i0.z += isYZ.z;
  i0.w += 1.0 - isYZ.z;
  vec4 i3 = clamp(i0, 0.0, 1.0), i2 = clamp(i0 - 1.0, 0.0, 1.0), i1 = clamp(i0 - 2.0, 0.0, 1.0);
  vec4 x1 = x0 - i1 + C.xxxx, x2 = x0 - i2 + C.yyyy, x3 = x0 - i3 + C.zzzz, x4 = x0 + C.wwww;
  i = mod289(i);
  float j0 = permf(permf(permf(permf(i.w) + i.z) + i.y) + i.x);
  vec4 j1 = perm(perm(perm(perm(
    i.w + vec4(i1.w, i2.w, i3.w, 1)) +
    i.z + vec4(i1.z, i2.z, i3.z, 1)) +
    i.y + vec4(i1.y, i2.y, i3.y, 1)) +
    i.x + vec4(i1.x, i2.x, i3.x, 1));
  vec4 ip = vec4(1.0 / 294.0, 1.0 / 49.0, 1.0 / 7.0, 0.0);
  vec4 p0 = grad4(j0, ip), p1 = grad4(j1.x, ip), p2 = grad4(j1.y, ip), p3 = grad4(j1.z, ip), p4 = grad4(j1.w, ip);
  vec4 nm = tIS(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= nm.x; p1 *= nm.y; p2 *= nm.z; p3 *= nm.w; p4 *= tISf(dot(p4, p4));
  vec3 m0 = max(0.6 - vec3(dot(x0, x0), dot(x1, x1), dot(x2, x2)), 0.0);
  vec2 m1 = max(0.6 - vec2(dot(x3, x3), dot(x4, x4)), 0.0);
  m0 = m0 * m0; m1 = m1 * m1;
  return 49.0 * (dot(m0 * m0, vec3(dot(p0, x0), dot(p1, x1), dot(p2, x2))) + dot(m1 * m1, vec2(dot(p3, x3), dot(p4, x4))));
}

float s01(vec4 p) { return (sn4(p) + 1.0) / 2.0; }

float fS4(vec4 p, int n, float d, float l) {
  float ta = 0.0, v = 0.0;
  for (int i = 0; i < 6; i++) {
    if (i >= n) break;
    ta += 1.0 / pow(d, float(i));
    v += s01(p * pow(l, float(i))) / pow(d, float(i));
  }
  return v / ta;
}

float smSh(float x, float s) {
  float o = 0.5 - (1.0 / s);
  return smoothstep(o, 1.0 - o, x);
}

// Rotation
mat3 rotY(float a) {
  float c = cos(a), s = sin(a);
  return mat3(c, 0, s, 0, 1, 0, -s, 0, c);
}

// Filmic tonemap + gamma (from standalone renderer)
vec3 tone(vec3 c) {
  float e = 1.5;
  c *= e / (1.0 + c / e);
  return pow(c, vec3(1.0 / 2.4));
}

void main() {
  vec3 normalW = normalize(vNormalW);
  vec3 viewDir = normalize(cameraPosition - vPositionW);
  vec3 sunDir = normalize(u_starPosition - vPositionW);

  // === ROTATION (same as standalone) ===
  mat3 rot = rotY(u_time * RS + u_rotOff);
  vec3 rp = rot * vUnitSamplePoint;

  // === 4D NOISE BANDS (exact from standalone main()) ===
  float seedI = mod(u_seed, 1000.0);
  vec4 sp = vec4(rp * 2.0, seedI);
  sp.y *= 2.5; // stretch latitude for narrower bands
  float lat = sp.y;

  float warp = fS4(sp + vec4(seedI, 0, 0, u_time * 0.01), 5, 2.0, 2.0) * 2.0;
  float cd1 = fS4(vec4(lat + warp, seedI, -seedI, seedI), 3, 2.0, 2.0);
  float cd2 = fS4(vec4(lat - warp, seedI, -seedI, seedI), 3, 2.0, 2.0);

  vec3 alb = mix(u_color2, u_color1, smoothstep(0.4, 0.6, cd1));
  alb = mix(u_color3, alb, smSh(cd2, u_colorSharpness));

  // === LIGHTING ===
  float NdL = pow(clamp(dot(normalW, sunDir), 0.0, 1.0), 1.5);
  vec3 color = alb * (0.03 + NdL * u_starColor * 1.5);

  // Thermal glow (hot Jupiters — stronger on dark side)
  color += u_thermalColor * u_thermalStr * (0.5 + 0.5 * (1.0 - NdL));

  // Subtle specular — tighter highlight, lower intensity so band colors show through
  vec3 rf = normalize(reflect(-sunDir, normalW));
  float ph = pow(max(0.0, dot(viewDir, rf)), 40.0) * 0.04;
  color += vec3(ph);

  gl_FragColor = vec4(color, 1.0);
}
