// Rocky/telluric planet fragment shader — orbit-distance procedural surface
// Simplified from CosmosJourneyer telluricPlanetMaterial (AGPLv3)
// No texture lookups — pure noise-based coloring by planet type

precision highp float;

#define PI 3.1415926535897932384626433832795

varying vec3 vPositionW;
varying vec3 vNormalW;
varying vec3 vUnitSamplePoint;
varying vec3 vPosition;

uniform vec3 u_starPosition;
uniform vec3 u_starColor;
uniform float u_seed;

// Planet type: 0=rocky, 1=earthlike, 2=lava, 3=icy, 4=desert
uniform int u_planetType;

// Base colors per type (set from JS)
uniform vec3 u_baseColor1;   // primary surface color
uniform vec3 u_baseColor2;   // secondary surface color (variation)
uniform vec3 u_polarColor;   // polar/ice cap color

// ---- Simplex 3D noise (compact version) ----
vec3 mod289v3(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289v4(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 perm(vec4 x) { return mod289v4(((x * 34.0) + 10.0) * x); }

float snoise3(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);

  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);

  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;

  i = mod289v3(i);
  vec4 p = perm(perm(perm(
    i.z + vec4(0.0, i1.z, i2.z, 1.0)) +
    i.y + vec4(0.0, i1.y, i2.y, 1.0)) +
    i.x + vec4(0.0, i1.x, i2.x, 1.0));

  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = 1.79284291400159 - 0.85373472095314 *
    vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

// FBM (fractal Brownian motion)
float fbm(vec3 p, int octaves) {
  float value = 0.0;
  float amplitude = 0.5;
  float frequency = 1.0;
  for (int i = 0; i < 4; i++) {
    if (i >= octaves) break;
    value += amplitude * snoise3(p * frequency);
    frequency *= 2.0;
    amplitude *= 0.5;
  }
  return value;
}

void main() {
  vec3 normalW = normalize(vNormalW);
  vec3 samplePt = vUnitSamplePoint;

  // Seed offset for uniqueness
  vec3 seedOffset = vec3(mod(u_seed, 100.0), mod(u_seed * 0.37, 100.0), mod(u_seed * 0.71, 100.0));

  // Surface noise layers
  float continents = fbm(samplePt * 2.0 + seedOffset, 4) * 0.5 + 0.5;
  float detail = fbm(samplePt * 8.0 + seedOffset * 2.0, 3) * 0.5 + 0.5;
  float craters = 1.0 - smoothstep(0.6, 0.7, snoise3(samplePt * 12.0 + seedOffset * 3.0) * 0.5 + 0.5);

  // Latitude (for polar caps)
  float latitude = abs(samplePt.y);

  // Mix colors based on planet type
  vec3 albedo;

  if (u_planetType == 0) {
    // Rocky: grey-brown with craters
    float mix1 = continents * 0.7 + detail * 0.3;
    albedo = mix(u_baseColor1, u_baseColor2, mix1);
    albedo *= 0.8 + craters * 0.2; // crater darkening
  }
  else if (u_planetType == 1) {
    // Earthlike: oceans + continents + ice caps
    float ocean = smoothstep(0.45, 0.5, continents);
    vec3 oceanColor = vec3(0.05, 0.12, 0.35);
    vec3 landColor = mix(u_baseColor1, u_baseColor2, detail);
    albedo = mix(oceanColor, landColor, ocean);
    // Ice caps
    float iceCap = smoothstep(0.65, 0.85, latitude);
    albedo = mix(albedo, u_polarColor, iceCap);
  }
  else if (u_planetType == 2) {
    // Lava: dark rock with glowing cracks
    float cracks = smoothstep(0.4, 0.5, fbm(samplePt * 6.0 + seedOffset, 3) * 0.5 + 0.5);
    albedo = mix(u_baseColor1, u_baseColor2, cracks);
    // Emissive glow in cracks
    albedo += vec3(1.0, 0.3, 0.05) * cracks * 0.5;
  }
  else if (u_planetType == 3) {
    // Icy: white-blue with fracture lines
    float fractures = smoothstep(0.55, 0.6, snoise3(samplePt * 10.0 + seedOffset) * 0.5 + 0.5);
    albedo = mix(u_baseColor1, u_baseColor2, continents * 0.3 + fractures * 0.3);
    albedo = mix(albedo, u_polarColor, 0.3 + latitude * 0.3);
  }
  else {
    // Desert: tan-orange with dunes
    float dunes = fbm(samplePt * 5.0 + seedOffset, 3) * 0.5 + 0.5;
    albedo = mix(u_baseColor1, u_baseColor2, dunes);
    // Darker at poles
    albedo = mix(albedo, albedo * 0.6, smoothstep(0.6, 0.9, latitude));
  }

  // Bump mapping from noise (perturb normal)
  float bump = fbm(samplePt * 10.0 + seedOffset, 2);
  vec3 bumpedNormal = normalize(normalW + vec3(bump * 0.15));

  // PBR lighting (simplified)
  vec3 lightDir = normalize(u_starPosition - vPositionW);
  vec3 viewDir = normalize(cameraPosition - vPositionW);
  vec3 H = normalize(viewDir + lightDir);
  float NdotL = max(dot(bumpedNormal, lightDir), 0.0);
  float NdotH = max(dot(bumpedNormal, H), 0.0);

  // GGX specular (roughness ~0.7)
  float a = 0.49; // 0.7^2 ^2
  float denom = NdotH * NdotH * (a - 1.0) + 1.0;
  float D = a / (PI * denom * denom);

  vec3 diffuse = albedo / PI;
  vec3 specular = vec3(D * 0.03);
  vec3 Lo = (diffuse + specular) * u_starColor * NdotL;

  // Ambient so dark side isn't pure black
  Lo += albedo * 0.05;

  // Lava emissive addition
  if (u_planetType == 2) {
    float cracks = smoothstep(0.4, 0.5, fbm(samplePt * 6.0 + seedOffset, 3) * 0.5 + 0.5);
    Lo += vec3(1.0, 0.2, 0.02) * cracks * 0.3 * (1.0 - NdotL * 0.5);
  }

  gl_FragColor = vec4(Lo, 1.0);
}
