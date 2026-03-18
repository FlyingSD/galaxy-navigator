// Rocky/telluric planet — mesh-based adaptation of standalone ray-marched renderer
// Original: jsulpis procedural (GPL-3.0), adapted for Three.js SphereGeometry
// Noise from per-planet 3D texture (sampler3D), 6-layer altitude blending, clouds

precision highp float;
precision mediump sampler3D;

varying vec3 vPositionW;
varying vec3 vNormalW;
varying vec3 vUnitSamplePoint;

uniform vec3 u_starPosition;
uniform vec3 u_starColor;    // sun/star color for lighting tint

uniform float u_time;
uniform float u_rotOff;      // rotation offset (deterministic per planet)

// Terrain
uniform float u_noiseStr;    // noise strength (terrain amplitude)
uniform float u_terrScale;   // terrain frequency scale

// Clouds
uniform float u_cloudDens;   // cloud density 0-1
uniform float u_cloudScale;  // cloud noise frequency
uniform float u_cloudSpeed;  // cloud animation speed

// Atmosphere
uniform float u_atmosDens;   // atmosphere density for rim glow
uniform vec3 u_atmosColor;   // atmosphere rim color

// Thermal
uniform float u_thermalStr;  // thermal glow strength (lava worlds)
uniform vec3 u_thermalColor; // blackbody glow color

// 6 altitude color layers (from genRockyUniforms)
uniform vec3 u_waterDeep;
uniform vec3 u_waterSurf;
uniform vec3 u_sand;
uniform vec3 u_vegetation;
uniform vec3 u_rock;
uniform vec3 u_ice;

// Per-planet 3D noise texture (32^3 R8, unique random data)
uniform sampler3D u_noiseMap;

// === Constants (from standalone, exact values) ===
#define RS 0.1
#define WL 0.0
#define SL 0.028
#define TL 0.03
#define RL 0.1
#define IL 0.15
#define T  0.02
#define PI 3.14159265358979

// === Noise from 3D texture (doslovно from standalone) ===
float ns(vec3 p) {
  return texture(u_noiseMap, p * 0.05).r;
}

// FBM — exact copy from standalone (quality hardcoded to 6 octaves for mesh)
float fbm(vec3 p, int oc, float pe, float la, float ex) {
  float a = 0.5, f = 3.0, t = 0.0, n = 0.0;
  for (int i = 0; i < 6; i++) {
    if (i >= oc) break;
    t += ns(p * f) * a;
    n += a;
    a *= pe;
    f *= la;
  }
  t /= n;
  t = t * 0.8 + 0.1;
  return pow(t, ex);
}

// Rotation matrix — exact copy
mat3 rotY(float a) {
  float c = cos(a), s = sin(a);
  return mat3(c, 0, s, 0, 1, 0, -s, 0, c);
}

// Domain-warped FBM for clouds — exact copy
float dwF(vec3 p, int o, float pe, float la, float ex) {
  vec3 off = vec3(
    fbm(p, o, pe, la, ex),
    fbm(p + vec3(43.235, 23.112, 0.0), o, pe, la, ex),
    0.0
  );
  return fbm(p + off, 2, pe, la, ex);
}

// Planet noise (terrain height) — exact copy of pN from standalone
float pN(vec3 p) {
  float f = fbm(p * u_terrScale, 6, 0.5, 2.0, 5.0) * u_noiseStr;
  return mix(f / 3.0 + u_noiseStr / 50.0, f, smoothstep(SL, SL + T / 2.0, f * 5.0));
}

// Remap helper
float rm(float v, float a, float b, float c, float d) {
  return mix(c, d, (v - a) / (b - a));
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

  // === ROTATION (same as standalone PR macro) ===
  vec3 rc = rotY(u_time * RS + u_rotOff) * vUnitSamplePoint;

  // === TERRAIN ALTITUDE (exact pN + alt formula) ===
  float alt = 5.0 * pN(rc);

  // === 6-LAYER COLOR BLENDING (exact from standalone iP function) ===
  vec3 c = mix(u_waterDeep, u_waterSurf, smoothstep(WL, WL + T, alt));
  c = mix(c, u_sand, smoothstep(SL, SL + T / 2.0, alt));
  c = mix(c, u_vegetation, smoothstep(TL, TL + T, alt));
  c = mix(c, u_rock, smoothstep(RL, RL + T, alt));
  c = mix(c, u_ice, smoothstep(IL, IL + T, alt));

  // === CLOUDS (exact from standalone iP function) ===
  vec3 cc = (rc + vec3(u_time * 0.008 * u_cloudSpeed)) * u_cloudScale;
  float cd = rm(dwF(cc, 3, 0.3, 5.0, u_cloudScale), -1.0, 1.0, 0.0, 1.0);
  float ct = 1.0 - u_cloudDens * 0.5;
  cd *= smoothstep(ct, ct + 0.1, cd);
  cd *= smoothstep(RL, (RL + TL) / 2.0, alt);
  c = mix(c, vec3(1.0), cd);

  // === LIGHTING ===
  float NdL = pow(clamp(dot(normalW, sunDir), 0.0, 1.0), 1.5);

  // Diffuse + ambient (balanced for generated palettes, not fixed textures)
  vec3 Lo = c * (0.03 + NdL * u_starColor * 1.5);

  // Specular — only on water, tighter and dimmer so surface colors dominate
  float waterMask = smoothstep(SL + T, SL, alt);
  vec3 rf = normalize(reflect(-sunDir, normalW));
  float ph = pow(max(0.0, dot(viewDir, rf)), 30.0) * 0.08;
  Lo += waterMask * vec3(ph);

  // === THERMAL EMISSION (lava worlds) ===
  if (u_thermalStr > 0.0) {
    float lavaGlow = smoothstep(SL, WL, alt); // glow in low-altitude areas
    Lo += u_thermalColor * u_thermalStr * lavaGlow * (0.5 + 0.5 * (1.0 - NdL));
  }

  gl_FragColor = vec4(Lo, 1.0);
}
