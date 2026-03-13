// Gas planet fragment shader — adapted from CosmosJourneyer (AGPLv3)
// Ported from BabylonJS to Three.js
// Uses 4D simplex noise for animated cloud bands with PBR lighting

precision highp float;

#define PI 3.1415926535897932384626433832795

varying vec3 vPositionW;
varying vec3 vNormalW;
varying vec3 vUnitSamplePoint;
varying vec3 vPosition;

uniform vec3 u_starPosition;   // host star position in world space
uniform vec3 u_starColor;      // host star color

uniform vec3 u_color1;         // primary band color
uniform vec3 u_color2;         // secondary (dark) band color
uniform vec3 u_color3;         // tertiary band color
uniform float u_colorSharpness; // band edge sharpness (4.0-8.0)

uniform float u_time;
uniform float u_seed;

// ---- Simplex 4D noise (Ashima Arts, MIT License) ----

vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
float mod289(float x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 10.0) * x); }
float permute(float x) { return mod289(((x * 34.0) + 10.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
float taylorInvSqrt(float r) { return 1.79284291400159 - 0.85373472095314 * r; }

vec4 grad4(float j, vec4 ip) {
  const vec4 ones = vec4(1.0, 1.0, 1.0, -1.0);
  vec4 p, s;
  p.xyz = floor(fract(vec3(j) * ip.xyz) * 7.0) * ip.z - 1.0;
  p.w = 1.5 - dot(abs(p.xyz), ones.xyz);
  s = vec4(lessThan(p, vec4(0.0)));
  p.xyz = p.xyz + (s.xyz * 2.0 - 1.0) * s.www;
  return p;
}

#define F4 0.309016994374947451

float snoise(vec4 v) {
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
  vec4 i3 = clamp(i0, 0.0, 1.0);
  vec4 i2 = clamp(i0 - 1.0, 0.0, 1.0);
  vec4 i1 = clamp(i0 - 2.0, 0.0, 1.0);
  vec4 x1 = x0 - i1 + C.xxxx;
  vec4 x2 = x0 - i2 + C.yyyy;
  vec4 x3 = x0 - i3 + C.zzzz;
  vec4 x4 = x0 + C.wwww;
  i = mod289(i);
  float j0 = permute(permute(permute(permute(i.w) + i.z) + i.y) + i.x);
  vec4 j1 = permute(permute(permute(permute(
    i.w + vec4(i1.w, i2.w, i3.w, 1.0)) +
    i.z + vec4(i1.z, i2.z, i3.z, 1.0)) +
    i.y + vec4(i1.y, i2.y, i3.y, 1.0)) +
    i.x + vec4(i1.x, i2.x, i3.x, 1.0));
  vec4 ip = vec4(1.0 / 294.0, 1.0 / 49.0, 1.0 / 7.0, 0.0);
  vec4 p0 = grad4(j0, ip);
  vec4 p1 = grad4(j1.x, ip);
  vec4 p2 = grad4(j1.y, ip);
  vec4 p3 = grad4(j1.z, ip);
  vec4 p4 = grad4(j1.w, ip);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  p4 *= taylorInvSqrt(dot(p4, p4));
  vec3 m0 = max(0.6 - vec3(dot(x0, x0), dot(x1, x1), dot(x2, x2)), 0.0);
  vec2 m1 = max(0.6 - vec2(dot(x3, x3), dot(x4, x4)), 0.0);
  m0 = m0 * m0; m1 = m1 * m1;
  return 49.0 * (dot(m0 * m0, vec3(dot(p0, x0), dot(p1, x1), dot(p2, x2))) +
    dot(m1 * m1, vec2(dot(p3, x3), dot(p4, x4))));
}

float simplex401(vec4 p) { return (snoise(p) + 1.0) / 2.0; }

float fractalSimplex4(vec4 p, int nbOctaves, float decay, float lacunarity) {
  float totalAmplitude = 0.0;
  float value = 0.0;
  for (int i = 0; i < 5; i++) { // unrolled max 5 octaves
    if (i >= nbOctaves) break;
    totalAmplitude += 1.0 / pow(decay, float(i));
    vec4 sp = p * pow(lacunarity, float(i));
    value += simplex401(sp) / pow(decay, float(i));
  }
  return value / totalAmplitude;
}

// ---- Smooth sharpener ----
float smoothSharpener(float x, float s) {
  float offset = 0.5 - (1.0 / s);
  return smoothstep(offset, 1.0 - offset, x);
}

// ---- Simplified PBR (GGX + Schlick) ----
vec3 calculatePBR(vec3 albedo, vec3 N, vec3 L, vec3 V, vec3 lightColor) {
  vec3 H = normalize(V + L);
  float NdotL = max(dot(N, L), 0.0);
  float NdotH = max(dot(N, H), 0.0);

  // GGX distribution (roughness = 0.4)
  float a = 0.16; // 0.4^2 squared
  float denom = NdotH * NdotH * (a - 1.0) + 1.0;
  float D = a / (PI * denom * denom);

  // Simplified diffuse + specular
  vec3 diffuse = albedo / PI;
  vec3 specular = vec3(D * 0.04); // low metallic

  return (diffuse + specular) * lightColor * NdotL;
}

void main() {
  vec3 normalW = normalize(vNormalW);

  vec4 seededSamplePoint = vec4(vUnitSamplePoint * 2.0, mod(u_seed, 1000.0));
  seededSamplePoint.y *= 2.5; // stretch latitude for narrower bands

  float latitude = seededSamplePoint.y;
  float seedImpact = mod(u_seed, 1000.0);

  // Animated warping
  float warpingStrength = 2.0;
  float warping = fractalSimplex4(seededSamplePoint + vec4(seedImpact, 0.0, 0.0, u_time * 0.01), 5, 2.0, 2.0) * warpingStrength;

  // Two noise passes for 3-color palette mixing
  float colorDecision1 = fractalSimplex4(vec4(latitude + warping, seedImpact, -seedImpact, seedImpact), 3, 2.0, 2.0);
  float colorDecision2 = fractalSimplex4(vec4(latitude - warping, seedImpact, -seedImpact, seedImpact), 3, 2.0, 2.0);

  vec3 albedo = mix(u_color2, u_color1, smoothstep(0.4, 0.6, colorDecision1));
  albedo = 3.0 * mix(u_color3, albedo, smoothSharpener(colorDecision2, u_colorSharpness));

  // PBR lighting from host star
  vec3 lightDir = normalize(u_starPosition - vPositionW);
  vec3 viewDir = normalize(cameraPosition - vPositionW);

  vec3 Lo = calculatePBR(albedo, normalW, lightDir, viewDir, u_starColor);

  // Ambient term so dark side isn't completely black
  Lo += albedo * 0.06;

  gl_FragColor = vec4(Lo, 1.0);
}
