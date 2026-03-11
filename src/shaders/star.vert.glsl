
attribute float size;
attribute vec3 color;

uniform float u_opacity;

varying float vSize;
varying vec3 vColor;

void main() {
  vColor = color;

  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);

  // Distance attenuation: bright stars visible from solar system, huge up close
  float dist = length(mvPosition.xyz);
  float attenuation = clamp(600.0 / max(dist, 1.0), 0.05, 4.0);

  float finalSize = size * attenuation;
  vSize = finalSize;
  gl_PointSize = clamp(finalSize, 0.5, 28.0);

  gl_Position = projectionMatrix * mvPosition;
}
