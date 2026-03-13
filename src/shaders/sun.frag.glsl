// Procedural star surface — plasma + granulation + turbulence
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

// Sample noise at different scales for FBM effect in shader
float sampleNoise(vec3 p, float scale, float speed) {
  vec3 sp = rotateAround(p, vec3(0.0, 1.0, 0.0), time * speed);
  vec2 uv = toUV(sp) * scale;
  return texture2D(lut, uv).r;
}

void main() {
  vec3 p = vUnitSamplePoint;

  // === Multi-scale turbulent plasma ===

  // Large convection cells (slow rotation)
  float n1 = sampleNoise(p, 1.0, 0.02);
  float n2 = sampleNoise(p, 1.0, -0.015);
  float largeCells = n1 * n2;

  // Medium granulation (medium rotation, different axis tilt)
  vec3 p2 = rotateAround(p, normalize(vec3(1.0, 0.5, 0.0)), 0.3);
  float n3 = sampleNoise(p2, 2.5, 0.04);
  float n4 = sampleNoise(p2, 2.5, -0.03);
  float medGranules = n3 * n4;

  // Fine turbulence (fast, small scale)
  vec3 p3 = rotateAround(p, normalize(vec3(0.2, 1.0, 0.5)), 0.7);
  float n5 = sampleNoise(p3, 5.0, 0.06);
  float fineTurb = n5;

  // === Combine layers ===
  float combined = largeCells * 0.5 + medGranules * 0.35 + fineTurb * 0.15;

  // Boost contrast hard
  combined = smoothstep(0.05, 0.55, combined);

  // === Color mapping ===
  // Deep dark = dark red/brown (sunspots)
  // Medium = orange (photosphere)
  // Bright = yellow-white (faculae)
  vec3 darkColor  = vec3(0.6, 0.15, 0.02);   // deep red-brown
  vec3 midColor   = vec3(1.0, 0.6, 0.1);      // hot orange
  vec3 brightColor = vec3(1.0, 0.95, 0.6);    // yellow-white

  vec3 col;
  if (combined < 0.4) {
    col = mix(darkColor, midColor, combined / 0.4);
  } else {
    col = mix(midColor, brightColor, (combined - 0.4) / 0.6);
  }

  // === Limb darkening ===
  float NdotV = max(0.0, dot(vNormal, vec3(0.0, 0.0, 1.0)));
  float limb = 0.15 + 0.85 * pow(NdotV, 0.3);
  col *= limb;

  // Edge gets redder (chromosphere peek)
  col.r += (1.0 - NdotV) * 0.25;
  col.g += (1.0 - NdotV) * 0.05;

  // === Hot white core ===
  col += vec3(0.4, 0.35, 0.15) * pow(NdotV, 6.0);

  // HDR boost — values > 1.0 feed into bloom post-processing
  col *= 2.0;

  gl_FragColor = vec4(max(col, 0.0), 1.0);
}
