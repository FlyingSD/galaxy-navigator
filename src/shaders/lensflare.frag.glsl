// Based on CosmosJourneyer lensflare.glsl (AGPLv3)
// Adapted for Three.js postprocessing Effect

uniform float visibility;
uniform vec2 sunScreenPos; // sun position in UV space (0-1)
uniform float aspectRatio;
uniform vec3 flareColor;
uniform float sunAngularRadius;

vec3 lensflares(vec2 uv, vec2 pos, float fadeOut) {
  vec2 main_vec = uv - pos;
  vec2 uvd = uv * length(uv);

  float ang = atan(main_vec.y, main_vec.x);
  float dist = length(main_vec);
  dist = pow(dist, 0.1);

  float f0 = 1.0 / (length(uv - pos) * 25.0 + 1.0);
  f0 = pow(f0, 2.0);
  f0 = f0 + f0 * (sin((ang + 1.0 / 18.0) * 12.0) * 0.1 + dist * 0.1 + 0.8);
  f0 *= fadeOut;

  float f2 = max(1.0 / (1.0 + 32.0 * pow(length(uvd + 0.8 * pos), 2.0)), 0.0) * 0.25;
  float f22 = max(1.0 / (1.0 + 32.0 * pow(length(uvd + 0.85 * pos), 2.0)), 0.0) * 0.23;
  float f23 = max(1.0 / (1.0 + 32.0 * pow(length(uvd + 0.9 * pos), 2.0)), 0.0) * 0.21;

  vec2 uvx = mix(uv, uvd, -0.5);

  float f4 = max(0.01 - pow(length(uvx + 0.4 * pos), 2.4), 0.0) * 6.0;
  float f42 = max(0.01 - pow(length(uvx + 0.45 * pos), 2.4), 0.0) * 5.0;
  float f43 = max(0.01 - pow(length(uvx + 0.5 * pos), 2.4), 0.0) * 3.0;

  uvx = mix(uv, uvd, -0.4);

  float f5 = max(0.01 - pow(length(uvx + 0.2 * pos), 5.5), 0.0) * 2.0;
  float f52 = max(0.01 - pow(length(uvx + 0.4 * pos), 5.5), 0.0) * 2.0;
  float f53 = max(0.01 - pow(length(uvx + 0.6 * pos), 5.5), 0.0) * 2.0;

  uvx = mix(uv, uvd, -0.5);

  float f6 = max(0.01 - pow(length(uvx - 0.3 * pos), 1.6), 0.0) * 6.0;
  float f62 = max(0.01 - pow(length(uvx - 0.325 * pos), 1.6), 0.0) * 3.0;
  float f63 = max(0.01 - pow(length(uvx - 0.35 * pos), 1.6), 0.0) * 5.0;

  vec3 sunflare = vec3(f0);
  vec3 lensflare = vec3(f2 + f4 + f5 + f6, f22 + f42 + f52 + f62, f23 + f43 + f53 + f63);

  return sunflare + lensflare;
}

vec3 anflares(vec2 uv, float intensity, float stretch, float brightness) {
  uv.x *= 1.0 / (intensity * stretch);
  uv.y *= 0.5;
  return vec3(1.0 - smoothstep(0.0, 0.009, length(uv))) * brightness;
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  if (visibility <= 0.0) {
    outputColor = inputColor;
    return;
  }

  vec2 centeredUV = uv - 0.5;
  vec2 sunPos = sunScreenPos - 0.5;

  centeredUV.x *= aspectRatio;
  sunPos.x *= aspectRatio;

  float fadeOut = 1.0 - smoothstep(0.0, 0.1, sunAngularRadius);

  vec3 flare = lensflares(centeredUV * 1.5, sunPos * 1.5, fadeOut);

  vec3 anflare = pow(anflares(centeredUV - sunPos, 400.0, 0.5, 0.6) * fadeOut, vec3(4.0));
  anflare += smoothstep(0.0025, 1.0, anflare) * 10.0;
  anflare *= smoothstep(0.0, 1.0, anflare);

  vec3 sun = (flare + anflare) * flareColor * 2.0;

  // Fade when sun is near screen edge
  float edgeFade = smoothstep(0.0, 0.05, min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y)));

  vec3 col = inputColor.rgb + sun * visibility * edgeFade;

  outputColor = vec4(col, inputColor.a);
}
