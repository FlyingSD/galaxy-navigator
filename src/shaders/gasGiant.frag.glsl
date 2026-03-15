// Gas giant: JPG texture + animated differential rotation + Great Red Spot vortex
// Based on techniques from form.dev/noise/jupiter-shader and Shadertoy references

precision highp float;

uniform sampler2D u_texture;
uniform float u_time;
uniform vec3 u_sunPosition;

varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vPositionW;

// Simple 2D noise
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.0;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = vUv;

  // Latitude: 0.5 = equator, 0/1 = poles
  float lat = uv.y;
  float equatorFactor = 1.0 - abs(lat - 0.5) * 2.0; // 1 at equator, 0 at poles

  // 1. Differential rotation — equator rotates ~5min faster than poles (real Jupiter)
  float rotSpeed = 0.03 + equatorFactor * 0.012;
  uv.x += u_time * rotSpeed;

  // 2. Small-scale turbulence — domain warping for storm swirls
  float nx = fbm(vec2(uv.x * 8.0 + u_time * 0.02, uv.y * 12.0));
  float ny = fbm(vec2(uv.x * 6.0 - u_time * 0.015, uv.y * 10.0 + 5.0));
  uv.x += nx * 0.006;
  uv.y += ny * 0.002; // less vertical — keep bands horizontal

  // 3. Great Red Spot vortex (only for Jupiter — seed-based)
  vec2 spotCenter = vec2(fract(0.65 + u_time * 0.032), 0.37);
  vec2 spotDelta = uv - spotCenter;
  // Handle wrapping
  if (spotDelta.x > 0.5) spotDelta.x -= 1.0;
  if (spotDelta.x < -0.5) spotDelta.x += 1.0;
  spotDelta.y *= 2.5; // elliptical
  float spotDist = length(spotDelta);
  float spotRadius = 0.08;
  if (spotDist < spotRadius) {
    float swirl = (1.0 - spotDist / spotRadius) * 1.5 + u_time * 0.4;
    float s = sin(swirl);
    float c = cos(swirl);
    vec2 rotated = vec2(spotDelta.x * c - spotDelta.y * s, spotDelta.x * s + spotDelta.y * c);
    rotated.y /= 2.5;
    uv = spotCenter + rotated;
  }

  // Wrap UV
  uv.x = fract(uv.x);
  uv.y = clamp(uv.y, 0.005, 0.995);

  // Sample texture
  vec3 albedo = texture2D(u_texture, uv).rgb;

  // Lighting from Sun
  vec3 lightDir = normalize(u_sunPosition - vPositionW);
  float ndl = max(dot(normalize(vNormalW), lightDir), 0.0);

  vec3 color = albedo * (ndl * 0.85 + 0.15);

  gl_FragColor = vec4(color, 1.0);
}
