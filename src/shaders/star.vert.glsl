
attribute float size;
attribute vec3 color;

uniform float u_opacity;

varying float vSize;
varying vec3 vColor;

void main() {
  vColor = color;

  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);

  // Size based purely on magnitude (stored in size attribute)
  // Bright stars (large size) get bigger points
  float finalSize = size * 1.5;

  vSize = finalSize;
  gl_PointSize = clamp(finalSize, 0.8, 24.0);

  gl_Position = projectionMatrix * mvPosition;
}
