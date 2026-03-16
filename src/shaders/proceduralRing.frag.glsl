// Procedural ring fragment shader — noise-based ice/dust bands
// Based on Cosmos Journeyer ringsPatternLUT.glsl (AGPL-3.0)
// by Barthélemy Paléologue

precision highp float;

varying vec2 vUv;

uniform float u_seed;
uniform float u_frequency;
uniform vec3 u_iceAlbedo;
uniform vec3 u_dustAlbedo;
uniform float u_innerRadius;
uniform float u_outerRadius;
uniform vec3 u_sunDirection;

// --- noise1D (Cosmos Journeyer) ---
float mod289(float x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289v(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 perm(vec4 x) { return mod289v(((x * 34.0) + 1.0) * x); }

float noise(float r) {
  float a = floor(r);
  float d = r - a;
  d = d * d * (3.0 - 2.0 * d);
  vec4 b = vec4(a) + vec4(0.0, 1.0, 0.0, 1.0);
  vec4 k1 = perm(b.xyxy);
  vec4 k2 = perm(k1.xyxy + b.zzww);
  vec4 c = k2 + vec4(a);
  vec4 k3 = perm(c);
  vec4 k4 = perm(c + 1.0);
  vec4 o1 = fract(k3 * (1.0 / 41.0));
  vec4 o2 = fract(k4 * (1.0 / 41.0));
  vec4 o3 = o2 * d + o1 * (1.0 - d);
  vec2 o4 = o3.yw * d + o3.xz * (1.0 - d);
  return o4.y * d + o4.x * (1.0 - d);
}

float completeNoise(float r, int nbOctaves, float decay, float lacunarity) {
  float totalAmplitude = 0.0;
  float amp = 1.0;
  float samplePointMultiplier = 1.0;
  float value = 0.0;
  for (int i = 0; i < 8; i++) {
    if (i >= nbOctaves) break;
    amp /= decay;
    samplePointMultiplier *= lacunarity;
    totalAmplitude += amp;
    value += amp * noise(r * samplePointMultiplier);
  }
  return value / totalAmplitude;
}

// --- remap ---
float remap(float value, float low1, float high1, float low2, float high2) {
  return low2 + (value - low1) * (high2 - low2) / (high1 - low1);
}

// --- seed hash ---
float ringSeedHash(float p) {
  vec3 p3 = fract(vec3(p) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  // RingGeometry UV is polar: center at (0.5, 0.5), inner at ratio*0.5, outer at 0.5
  // Convert to radial 0..1 (inner→outer)
  float uvDist = length(vUv - vec2(0.5));
  float innerUV = u_innerRadius / u_outerRadius * 0.5;
  float distance01 = remap(uvDist, innerUV, 0.5, 0.0, 1.0);
  distance01 = clamp(distance01, 0.0, 1.0);
  float distanceToPlanet = remap(distance01, 0.0, 1.0, u_innerRadius, u_outerRadius);

  float hashedSeed = ringSeedHash(u_seed);

  // Macro ring structure — broad gaps
  float macroRingDensity = completeNoise(hashedSeed + distanceToPlanet * 1e-6 * u_frequency * 0.05, 1, 2.0, 2.0);
  macroRingDensity = smoothstep(0.0, 0.7, macroRingDensity);

  // Micro ring detail — fine stripes
  float microRingDensity = completeNoise(hashedSeed + distanceToPlanet * 1e-6 * u_frequency * 5.0, 5, 2.0, 2.0);

  // Medium structure
  float mediumRingDensity = completeNoise(hashedSeed + distanceToPlanet * 1e-6 * u_frequency, 5, 2.0, 2.0);
  mediumRingDensity = remap(mediumRingDensity, 0.0, 1.0, 0.4, 1.6);

  float ringDensity = macroRingDensity * microRingDensity * mediumRingDensity;

  // Opacity from density (Beer-Lambert)
  // Higher frequency = thinner individual rings = lower overall opacity
  float thicknessFactor = clamp(20.0 / u_frequency, 0.3, 2.0);
  float ringOpacity = 1.0 - exp(-ringDensity * thicknessFactor);

  // Fade at edges
  ringOpacity *= smoothstep(0.0, 0.03, distance01);
  ringOpacity *= 1.0 - smoothstep(0.97, 1.0, distance01);

  // Ice vs dust composition
  float dustCenter = remap(completeNoise(ringSeedHash(u_seed + 97.0), 1, 2.0, 2.0), 0.0, 1.0, 0.15, 0.85);
  float dustHalfWidth = remap(completeNoise(ringSeedHash(u_seed + 101.0), 1, 2.0, 2.0), 0.0, 1.0, 0.08, 0.28);
  float profileNoise = completeNoise(ringSeedHash(u_seed + 107.0), 1, 2.0, 2.0);

  float centerProfile = 1.0 - smoothstep(dustHalfWidth, dustHalfWidth * 1.8, abs(distance01 - dustCenter));
  float edgeProfile = smoothstep(0.12, 0.48, abs(distance01 - 0.5));

  float baseDustFraction = mix(centerProfile, edgeProfile, profileNoise);

  // Broad + fine composition variation
  float dustNoise = remap(completeNoise(ringSeedHash(u_seed + 17.0) + distanceToPlanet * 1e-6 * u_frequency * 0.45, 3, 2.0, 2.0), 0.0, 1.0, -0.22, 0.22);
  float fineDustNoise = remap(completeNoise(ringSeedHash(u_seed + 43.0) + distanceToPlanet * 1e-6 * u_frequency * 2.2, 2, 2.0, 2.0), 0.0, 1.0, -0.12, 0.12);
  float densityBias = remap(ringDensity, 0.0, 1.0, -0.1, 0.1);

  float dustFraction = clamp(baseDustFraction + dustNoise + fineDustNoise + densityBias, 0.0, 1.0);
  dustFraction = smoothstep(0.22, 0.78, dustFraction);
  dustFraction = clamp((dustFraction - 0.5) * 1.2 + 0.5, 0.0, 1.0);

  vec3 ringAlbedo = mix(u_iceAlbedo, u_dustAlbedo, dustFraction);

  // Simple diffuse lighting from sun
  // Ring is flat in XZ plane — normal is (0,1,0) or (0,-1,0)
  float ndotl = abs(u_sunDirection.y) * 0.6 + 0.4; // soft ambient + directional
  vec3 litColor = ringAlbedo * ndotl;

  gl_FragColor = vec4(litColor, ringOpacity);
}
