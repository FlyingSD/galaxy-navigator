// Volumetric nebula fog — ray marching through procedural 3D noise
// Based on Cosmos Journeyer starmapNebulaFog.glsl (AGPL-3.0)
// by Barthélemy Paléologue
//
// Adapted for postprocessing Effect (mainImage API)

#define RAYMARCH_STEPS 10

uniform vec3 u_cameraPosition;
uniform mat4 u_inverseProjection;
uniform mat4 u_inverseView;
uniform float u_intensity;
uniform float u_cellSize;
uniform vec3 u_cellId;
uniform vec3 u_cellOffset;

const float maxFogDistance = 8000.0;

// --- hash functions ---
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

vec3 smoothHermite(vec3 t) {
  return t * t * (3.0 - 2.0 * t);
}

// --- world position from UV ---
vec3 worldFromUV(vec2 pos) {
  vec4 ndc = vec4(pos.xy * 2.0 - 1.0, 1.0, 1.0);
  vec4 posVS = u_inverseProjection * ndc;
  vec4 posWS = u_inverseView * posVS;
  return posWS.xyz / posWS.w;
}

// --- cell-based noise for infinite nebulae ---
vec3 decomposeNebulaPosition(vec3 samplePointLocal, out vec3 sampleCellId) {
  vec3 sampleCellPosition = (samplePointLocal + u_cellOffset) / u_cellSize;
  vec3 sampleCellDelta = floor(sampleCellPosition);
  sampleCellId = u_cellId + sampleCellDelta;
  return fract(sampleCellPosition);
}

float cellValueNoise(vec3 sampleCellId, vec3 sampleCellLocal, float frequency, vec3 phase) {
  vec3 latticePosition = sampleCellLocal * frequency;
  vec3 latticeBase = floor(latticePosition);
  vec3 latticeFraction = fract(latticePosition);
  vec3 weight = smoothHermite(latticeFraction);
  vec3 baseCorner = sampleCellId * frequency + latticeBase + phase;

  float c000 = hash13(baseCorner);
  float c100 = hash13(baseCorner + vec3(1.0, 0.0, 0.0));
  float c010 = hash13(baseCorner + vec3(0.0, 1.0, 0.0));
  float c110 = hash13(baseCorner + vec3(1.0, 1.0, 0.0));
  float c001 = hash13(baseCorner + vec3(0.0, 0.0, 1.0));
  float c101 = hash13(baseCorner + vec3(1.0, 0.0, 1.0));
  float c011 = hash13(baseCorner + vec3(0.0, 1.0, 1.0));
  float c111 = hash13(baseCorner + vec3(1.0, 1.0, 1.0));

  float ix00 = mix(c000, c100, weight.x);
  float ix10 = mix(c010, c110, weight.x);
  float ix01 = mix(c001, c101, weight.x);
  float ix11 = mix(c011, c111, weight.x);
  float iy0 = mix(ix00, ix10, weight.y);
  float iy1 = mix(ix01, ix11, weight.y);
  return mix(iy0, iy1, weight.z);
}

float fbmCellNoise(vec3 sampleCellId, vec3 sampleCellLocal, float baseFrequency, int octaveCount, vec3 phase) {
  float value = 0.0;
  float weightSum = 0.0;
  float amplitude = 1.0;
  float frequency = baseFrequency;

  for (int octave = 0; octave < 5; octave++) {
    if (octave >= octaveCount) break;
    vec3 octavePhase = phase + vec3(float(octave) * 17.0, float(octave) * 31.0, float(octave) * 47.0);
    value += cellValueNoise(sampleCellId, sampleCellLocal, frequency, octavePhase) * amplitude;
    weightSum += amplitude;
    amplitude *= 0.5;
    frequency *= 2.0;
  }

  return value / max(weightSum, 1e-5);
}

// --- nebula density and color ---
float nebulaDensity(vec3 sampleCellId, vec3 sampleCellLocal, out float colorWeight) {
  float broadShape = fbmCellNoise(sampleCellId, sampleCellLocal, 5.0, 4, vec3(0.0));
  float detail = fbmCellNoise(sampleCellId, sampleCellLocal, 12.0, 2, vec3(7.2, -3.8, 1.4));
  float microDetail = cellValueNoise(sampleCellId, sampleCellLocal, 32.0, vec3(-2.0, 5.0, -7.0));

  float structure = broadShape * 0.62 + detail * 0.28 + microDetail * 0.10;
  float diffuseCloud = smoothstep(0.12, 0.82, structure);
  colorWeight = smoothstep(0.18, 0.82, diffuseCloud);

  return 0.10 + diffuseCloud * 0.42;
}

vec3 nebulaColor(vec3 sampleCellId, vec3 sampleCellLocal) {
  float tint = fbmCellNoise(sampleCellId, sampleCellLocal, 8.0, 2, vec3(-3.0, 6.0, -2.0));
  float accent = cellValueNoise(sampleCellId, sampleCellLocal, 16.0, vec3(13.0, 2.0, -11.0));
  float dust = cellValueNoise(sampleCellId, sampleCellLocal, 11.0, vec3(-4.0, 9.0, 1.0));

  // Emission nebula colors
  vec3 hydrogenRed = vec3(0.42, 0.18, 0.22);    // Hα emission
  vec3 dustyViolet = vec3(0.22, 0.20, 0.34);     // scattered starlight
  vec3 oxygenCyan = vec3(0.12, 0.30, 0.34);      // OIII emission
  vec3 warmDust = vec3(0.30, 0.24, 0.20);         // thermal dust

  vec3 color = mix(dustyViolet, hydrogenRed, smoothstep(0.16, 0.88, tint));
  color = mix(color, oxygenCyan, smoothstep(0.62, 0.95, accent));
  color = mix(color, warmDust, smoothstep(0.45, 0.95, dust));
  return mix(vec3(0.08, 0.09, 0.13), color, 0.68);
}

// --- ray march ---
vec4 raymarchNebula(vec3 rayOrigin, vec3 rayDirection) {
  float marchDistance = maxFogDistance;
  float stepSize = marchDistance / float(RAYMARCH_STEPS);

  vec3 scatteredLight = vec3(0.0);
  float transmittance = 1.0;
  float t = 0.5 * stepSize;

  for (int i = 0; i < RAYMARCH_STEPS; i++) {
    vec3 samplePoint = rayOrigin + rayDirection * t;
    float edgeFade = 1.0 - smoothstep(
      marchDistance - 4.0 * stepSize,
      marchDistance + 1.0 * stepSize,
      t
    );
    float colorWeight = 0.0;
    vec3 sampleCellId = vec3(0.0);
    vec3 sampleCellLocal = decomposeNebulaPosition(samplePoint, sampleCellId);
    float density = nebulaDensity(sampleCellId, sampleCellLocal, colorWeight) * edgeFade;
    vec3 color = nebulaColor(sampleCellId, sampleCellLocal);
    vec3 localFogColor = mix(vec3(0.02, 0.022, 0.032), color, colorWeight);

    float extinction = density * stepSize * 0.06;
    scatteredLight += localFogColor * density * stepSize * transmittance;
    transmittance *= exp(-extinction);
    if (transmittance < 0.03) break;

    t += stepSize;
  }

  float fogStrength = u_intensity * smoothstep(0.0, 1200.0, marchDistance);
  float composedTransmittance = mix(1.0, transmittance, fogStrength);
  vec3 fogColor = scatteredLight * 0.075 * fogStrength;

  return vec4(fogColor, composedTransmittance);
}

// --- postprocessing Effect entry point ---
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 pixelWorldPosition = worldFromUV(uv);
  vec3 rayDirection = normalize(pixelWorldPosition - u_cameraPosition);

  vec4 fogData = raymarchNebula(u_cameraPosition, rayDirection);

  // Composite: scene * transmittance + fog color
  vec3 finalColor = inputColor.rgb * fogData.a + fogData.rgb;

  // Dither to prevent banding
  finalColor += (hash12(uv * vec2(4096.0, 2160.0)) - 0.5) / 255.0;

  outputColor = vec4(finalColor, inputColor.a);
}
