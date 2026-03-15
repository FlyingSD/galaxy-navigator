
attribute float absMag;
attribute vec3 color;

uniform float u_opacity;
uniform float u_parsecToUnit;

varying float vSize;
varying vec3 vColor;

void main() {
  vColor = color;

  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);

  // Distance from camera in parsecs
  float dist = length(mvPosition.xyz);
  float distPc = max(dist / u_parsecToUnit, 0.001);

  // Apparent magnitude from current camera distance
  float log10distPc = log(distPc) * 0.4342944819; // 1/ln(10)
  float appMag = absMag + 5.0 * log10distPc - 5.0;

  // Size from apparent magnitude: brighter = bigger
  // Base 40: bright stars are huge and unmistakable, dim ones are faint dots
  //   Sirius  (appMag -3.0) → clamp 65
  //   Vega    (appMag  0.0) → 40
  //   Regulus (appMag  1.4) → 20
  //   mag 3   (15 pc)       →  9
  //   mag 4   (30 pc)       →  5  ← interactive threshold
  //   mag 6   (100 pc)      →  2  ← background dot only
  float rawSize = 50.0 * pow(10.0, -0.22 * appMag);

  rawSize = clamp(rawSize, 0.8, 80.0);

  vSize = rawSize;
  gl_PointSize = rawSize;

  gl_Position = projectionMatrix * mvPosition;
}
