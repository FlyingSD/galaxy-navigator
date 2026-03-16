// Volumetric nebula — adapted from Shadertoy reference
// Object-space ray march, disk+spiral+fbm, emission accumulation

precision highp float;

#define STEPS 16

varying vec3 v_localPos;
varying vec3 v_cameraLocal;

uniform float u_radius;
uniform vec3 u_color1;   // edge/emission color
uniform vec3 u_color2;   // center glow color
uniform float u_density;
uniform float u_seed;

// --- noise ---
float hash(float n) {
  return fract(sin(n + u_seed * 3.17) * 43758.5453);
}

float noise3D(vec3 x) {
  vec3 p = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  float n = p.x + p.y * 57.0 + p.z * 113.0;
  return 1.0 - 0.82 * mix(
    mix(mix(hash(n), hash(n + 1.0), f.x),
        mix(hash(n + 57.0), hash(n + 58.0), f.x), f.y),
    mix(mix(hash(n + 113.0), hash(n + 114.0), f.x),
        mix(hash(n + 170.0), hash(n + 171.0), f.x), f.y),
    f.z);
}

float fbm(vec3 p) {
  return noise3D(p * 0.06125) * 0.5 + noise3D(p * 0.125) * 0.25
       + noise3D(p * 0.25) * 0.125 + noise3D(p * 0.4) * 0.2;
}

// --- disk shape ---
float length8(vec2 p) {
  p = p * p; p = p * p; p = p * p;
  return pow(p.x + p.y, 1.0 / 8.0);
}

float Disk(vec3 p, vec3 t) {
  vec2 q = vec2(length(p.xy) - t.x, p.z * 0.5);
  return max(length8(q) - t.y, abs(p.z) - t.z);
}

// --- spiral noise ---
const float nudge = 0.9;
const float normalizer = 0.7432941;

float SpiralNoiseC(vec3 p) {
  float n = 0.0;
  float iter = 2.0;
  for (int i = 0; i < 5; i++) {
    n += -abs(sin(p.y * iter) + cos(p.x * iter)) / iter;
    p.xy += vec2(p.y, -p.x) * nudge;
    p.xy *= normalizer;
    p.xz += vec2(p.z, -p.x) * nudge;
    p.xz *= normalizer;
    iter *= 1.733733;
  }
  return n;
}

// --- combined density field ---
float map(vec3 p) {
  float d = Disk(p.xzy, vec3(2.0, 1.8, 1.25));
  d += fbm(p * 90.0);
  d += SpiralNoiseC(p.zxy * 0.5123 + 100.0) * 3.0;
  return abs(d * 0.5) + 0.07;
}

// --- color from density and distance ---
vec3 computeColor(float td, float lDist) {
  vec3 result = mix(vec3(1.0, 0.9, 0.8), u_color1, td);
  vec3 colCenter = 7.0 * u_color2;
  vec3 colEdge = 1.5 * u_color1;
  result *= mix(colCenter, colEdge, min((lDist + 0.05) / 0.9, 1.15));
  return result;
}

void main() {
  vec3 ro = v_cameraLocal;
  vec3 rd = normalize(v_localPos - v_cameraLocal);

  // Ray-sphere in object space (sphere at origin, radius u_radius)
  float b2 = dot(ro, rd);
  float c2 = dot(ro, ro) - u_radius * u_radius;
  float disc = b2 * b2 - c2;

  float sq = sqrt(max(disc, 0.0));
  float t0 = max(-b2 - sq, 0.0);
  float t1 = -b2 + sq;
  if (t1 < 0.0) discard;

  // Scale factor: map object coords to shader space (~-3..3)
  float S = 3.0 / u_radius;

  float t = t0;
  const float h = 0.1;
  float ld = 0.0, td = 0.0;
  vec4 sum = vec4(0.0);

  for (int i = 0; i < STEPS; i++) {
    vec3 objPos = ro + t * rd;
    vec3 pos = objPos * S; // scaled for noise functions
    if (td > 0.9 || t > t1 || sum.a > 0.99) break;

    float d = map(pos);
    d = max(d, 0.0);

    vec3 ldst = -pos; // direction to center
    float lDist = max(length(ldst), 0.001);

    // Ambient glow
    sum.rgb += u_color2 / (lDist * lDist * 10.0) / 80.0;
    sum.rgb += u_color1 / exp(lDist * lDist * lDist * 0.08) / 30.0;

    if (d < h) {
      ld = h - d;
      float w = (1.0 - td) * ld;
      td += w + 1.0 / 200.0;
      vec4 col = vec4(computeColor(td, lDist), td);
      sum += sum.a * vec4(sum.rgb, 0.0) * 0.2;
      col.a *= 0.2 * u_density;
      col.rgb *= col.a;
      sum = sum + col * (1.0 - sum.a);
    }

    td += 1.0 / 70.0;

    // Adaptive step — larger steps in empty space, scaled to object size
    vec3 roScaled = ro * S;
    t += max(d * 0.1 * max(min(length(ldst), length(roScaled)), 1.0), 0.01) / S;
  }

  sum *= 1.0 / exp(ld * 0.2) * 0.6;
  sum = clamp(sum, 0.0, 1.0);
  sum.xyz = sum.xyz * sum.xyz * (3.0 - 2.0 * sum.xyz);

  if (sum.a < 0.003) discard;

  gl_FragColor = vec4(sum.xyz, sum.a);
}
