// Procedural planet fragment shader
// Adapted from jsulpis/realtime-planet-shader (GPL-3.0)
// Biome coloring by altitude: water → sand → trees → rock → ice
// Domain warping FBM for clouds
precision highp float;
precision mediump sampler3D;

in vec3 vObjPosition;
in vec3 vWorldNormal;
in vec3 vViewNormal;
in vec3 vWorldPos;

out vec4 fragColor;

uniform float time;
uniform sampler3D noiseTex;  // 32x32x32 3D value noise

// Controllable uniforms
uniform float noiseStrength;   // terrain height (0.0-0.4)
uniform float terrainScale;    // terrain frequency (0.2-1.5)
uniform float cloudsDensity;   // cloud coverage (0.0-1.0)
uniform float cloudsScale;     // cloud frequency (0.3-1.5)
uniform float cloudsSpeed;     // cloud animation speed
uniform vec3 atmosphereColor;  // atmosphere tint
uniform float atmosphereDensity; // atmosphere intensity

// Biome colors
#define WATER_COLOR_DEEP vec3(0.01, 0.05, 0.15)
#define WATER_COLOR_SURFACE vec3(0.02, 0.12, 0.27)
#define SAND_COLOR vec3(1.0, 1.0, 0.85)
#define TREE_COLOR vec3(0.02, 0.1, 0.06)
#define ROCK_COLOR vec3(0.15, 0.12, 0.12)
#define ICE_COLOR vec3(0.8, 0.9, 0.9)
#define CLOUD_COLOR vec3(1.0, 1.0, 1.0)

// Altitude thresholds
#define WATER_SURFACE_LEVEL 0.0
#define SAND_LEVEL 0.028
#define TREE_LEVEL 0.03
#define ROCK_LEVEL 0.1
#define ICE_LEVEL 0.15
#define TRANSITION 0.02

#define ROTATION_SPEED 0.1
#define SUN_COLOR vec3(1.0, 1.0, 0.9)

float noise(vec3 p) {
  return texture(noiseTex, p * 0.05).r;
}

// FBM from SimonDev / jsulpis
float fbm(vec3 p, int octaves, float persistence, float lacunarity, float exponentiation) {
  float amplitude = 0.5;
  float frequency = 3.0;
  float total = 0.0;
  float normalization = 0.0;

  for (int i = 0; i < 6; i++) {
    if (i >= octaves) break;
    float noiseValue = noise(p * frequency);
    total += noiseValue * amplitude;
    normalization += amplitude;
    amplitude *= persistence;
    frequency *= lacunarity;
  }

  total /= normalization;
  total = total * 0.8 + 0.1;
  total = pow(total, exponentiation);

  return total;
}

// Domain warping for clouds
float domainWarpingFBM(vec3 p, int octaves, float persistence, float lacunarity, float exponentiation) {
  vec3 offset = vec3(
    fbm(p, octaves, persistence, lacunarity, exponentiation),
    fbm(p + vec3(43.235, 23.112, 0.0), octaves, persistence, lacunarity, exponentiation),
    0.0
  );

  return fbm(p + 1.0 * offset, 2, persistence, lacunarity, exponentiation);
}

// Rotation matrix around Y axis
mat3 rotateY(float angle) {
  float c = cos(angle);
  float s = sin(angle);
  return mat3(
    vec3(c, 0, s),
    vec3(0, 1, 0),
    vec3(-s, 0, c)
  );
}

float remap(float v, float inMin, float inMax, float outMin, float outMax) {
  float t = (v - inMin) / (inMax - inMin);
  return mix(outMin, outMax, t);
}

// Terrain height from FBM
float planetNoise(vec3 p) {
  float f = fbm(p * terrainScale, 6, 0.5, 2.0, 5.0) * noiseStrength;

  // Flatten on oceans
  return mix(
    f / 3.0 + noiseStrength / 50.0,
    f,
    smoothstep(SAND_LEVEL, SAND_LEVEL + TRANSITION / 2.0, f * 5.0)
  );
}

void main() {
  // Object-space position on unit sphere, with animated rotation
  vec3 p = normalize(vObjPosition);
  mat3 rot = rotateY(time * ROTATION_SPEED);
  vec3 rotatedP = rot * p;

  // === TERRAIN ALTITUDE ===
  float altitude = 5.0 * planetNoise(rotatedP);

  // === BIOME COLORING ===
  vec3 color = mix(WATER_COLOR_DEEP, WATER_COLOR_SURFACE, smoothstep(WATER_SURFACE_LEVEL, WATER_SURFACE_LEVEL + TRANSITION, altitude));
  color = mix(color, SAND_COLOR, smoothstep(SAND_LEVEL, SAND_LEVEL + TRANSITION / 2.0, altitude));
  color = mix(color, TREE_COLOR, smoothstep(TREE_LEVEL, TREE_LEVEL + TRANSITION, altitude));
  color = mix(color, ROCK_COLOR, smoothstep(ROCK_LEVEL, ROCK_LEVEL + TRANSITION, altitude));
  color = mix(color, ICE_COLOR, smoothstep(ICE_LEVEL, ICE_LEVEL + TRANSITION, altitude));

  // === CLOUDS ===
  vec3 cloudsCoord = (rotatedP + vec3(time * 0.008 * cloudsSpeed)) * cloudsScale;
  float clouds = remap(domainWarpingFBM(cloudsCoord, 3, 0.3, 5.0, cloudsScale), -1.0, 1.0, 0.0, 1.0);
  float cloudsThreshold = 1.0 - cloudsDensity * 0.5;
  clouds *= smoothstep(cloudsThreshold, cloudsThreshold + 0.1, clouds);
  // No clouds over mountains
  clouds *= smoothstep(ROCK_LEVEL, (ROCK_LEVEL + TREE_LEVEL) / 2.0, altitude);
  color = mix(color, CLOUD_COLOR, clouds);

  // === LIGHTING ===
  vec3 sunDir = normalize(-vWorldPos); // sun at origin
  vec3 wn = normalize(vWorldNormal);
  float NdotL = pow(clamp(dot(wn, sunDir), 0.0, 1.0), 2.0); // softened shadow
  vec3 diffuse = NdotL * SUN_COLOR * 2.0;
  color = color * (0.01 + diffuse);

  // === OCEAN SPECULAR ===
  float isWater = 1.0 - smoothstep(SAND_LEVEL, SAND_LEVEL + TRANSITION, altitude);
  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  vec3 reflected = normalize(reflect(-sunDir, wn));
  float phong = pow(max(0.0, dot(viewDir, reflected)), 10.0) * 0.2;
  color += isWater * vec3(phong) * SUN_COLOR;

  // === ATMOSPHERE ===
  float NdotV = max(0.0, dot(normalize(vViewNormal), vec3(0.0, 0.0, 1.0)));
  float edge = 1.0 - NdotV;

  // Multi-layer atmosphere glow (jsulpis technique)
  float sunFacing = pow(clamp(remap(dot(sunDir, wn), -1.0, 0.5, 0.0, 1.0), 0.0, 1.0), 5.0);
  sunFacing *= atmosphereDensity;

  vec3 atmo = vec3(0.0);
  atmo += pow(edge, 12.0) * 0.5;   // sharp bright rim
  atmo += pow(edge, 6.0) * 0.3;    // inner glow
  atmo += pow(edge, 3.0) * 0.03;   // medium spread
  atmo += pow(edge, 1.5) * 0.04;   // wide soft glow
  color += atmo * atmosphereColor * sunFacing;

  // === TONE MAPPING (Reinhard) ===
  float exposure = 1.5;
  color *= exposure / (1.0 + color / exposure);
  color = pow(color, vec3(1.0 / 2.4));

  fragColor = vec4(color, 1.0);
}
