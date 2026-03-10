
attribute float size;
attribute vec3 color;

uniform float starMin;
uniform float starMax;
uniform float u_opacity;

varying float vSize;
varying float vMag;
varying vec3 vColor;

void main() {
  vColor = color;
  vMag = size;

  // Magnitude → base size (brighter = larger)
  float normalizedMag = clamp(1.0 - size / 6.5, 0.0, 1.0);
  float baseSize = mix(starMin, starMax, normalizedMag);

  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  float depth = -mvPosition.z;

  // Distance attenuation: gentle — sqrt keeps far stars visible
  // Reference depth 600 = sphere r=200 * group scale 3
  float attenuation = sqrt(600.0 / max(depth, 10.0));
  float attenuatedSize = baseSize * attenuation;

  vSize = attenuatedSize;
  gl_PointSize = clamp(attenuatedSize, 1.0, 48.0);

  gl_Position = projectionMatrix * mvPosition;

  // Push stars to near-far plane: always visible regardless of far setting,
  // but behind all solid geometry (planets). Visual parallax preserved
  // because screen XY comes from real 3D positions.
  gl_Position.z = gl_Position.w * 0.999;
}
