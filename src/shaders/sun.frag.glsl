// Procedural star surface — plasma + granulation + turbulence
// Colors derived from starColor uniform (temperature → RGB via specrend)
precision highp float;

varying vec3 vPosition;
varying vec3 vUnitSamplePoint;
varying vec3 vNormal;

uniform vec3 starColor;
uniform float time;
uniform sampler2D lut;

#define PI 3.14159265358979

vec3 rotateAround(vec3 v, vec3 axis, float theta) {
  return cos(theta) * v + cross(axis, v) * sin(theta) + axis * dot(axis, v) * (1.0 - cos(theta));
}

vec2 toUV(vec3 n) {
  vec2 uv;
  uv.x = atan(-n.x, n.z) / (2.0 * PI) + 0.5;
  uv.y = acos(clamp(n.y, -1.0, 1.0)) / PI;
  return uv;
}

float sampleNoise(vec3 p, float scale, float speed) {
  vec3 sp = rotateAround(p, vec3(0.0, 1.0, 0.0), time * speed);
  vec2 uv = toUV(sp) * scale;
  return texture2D(lut, uv).r;
}

void main() {
  vec3 p = vUnitSamplePoint;

  // === Multi-scale turbulent plasma ===
  float n1 = sampleNoise(p, 1.0, 0.02);
  float n2 = sampleNoise(p, 1.0, -0.015);
  float largeCells = n1 * n2;

  vec3 p2 = rotateAround(p, normalize(vec3(1.0, 0.5, 0.0)), 0.3);
  float n3 = sampleNoise(p2, 2.5, 0.04);
  float n4 = sampleNoise(p2, 2.5, -0.03);
  float medGranules = n3 * n4;

  vec3 p3 = rotateAround(p, normalize(vec3(0.2, 1.0, 0.5)), 0.7);
  float n5 = sampleNoise(p3, 5.0, 0.06);
  float fineTurb = n5;

  float combined = largeCells * 0.5 + medGranules * 0.35 + fineTurb * 0.15;
  combined = smoothstep(0.05, 0.55, combined);

  // === Color mapping — NO white, all from starColor ===
  // Dark = deep saturated (sunspots, convection lanes)
  // Mid = photosphere (the star's true color)
  // Bright = slightly lighter, still in-hue (faculae, granulation peaks)

  vec3 darkColor = starColor * starColor * 0.45;      // squared = more saturated + darker
  vec3 midColor = starColor * 0.85;                     // slightly below full to leave headroom
  vec3 brightColor = starColor;                          // full color = the brightest it gets

  vec3 col;
  if (combined < 0.4) {
    col = mix(darkColor, midColor, combined / 0.4);
  } else {
    col = mix(midColor, brightColor, (combined - 0.4) / 0.6);
  }

  // === Limb darkening ===
  float NdotV = max(0.0, dot(vNormal, vec3(0.0, 0.0, 1.0)));
  float limb = 0.2 + 0.8 * pow(NdotV, 0.35);
  col *= limb;

  // Edge gets redder (chromosphere) — proportional to star warmth
  float warmth = starColor.r - starColor.b; // positive for warm stars, negative for blue
  float redShift = clamp(warmth, 0.0, 1.0);
  col.r += (1.0 - NdotV) * 0.15 * redShift;

  // HDR boost for bloom — moderate, preserves hue
  col *= 1.5;

  gl_FragColor = vec4(max(col, 0.0), 1.0);
}
