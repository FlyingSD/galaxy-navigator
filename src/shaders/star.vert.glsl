
attribute float size;
attribute vec3 color;

uniform float u_opacity;

varying float vSize;
varying vec3 vColor;

void main() {
  vColor = color;

  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);

  // Distance from camera to this star
  float dist = length(mvPosition.xyz);

  // Close range: star grows dramatically (fly-to experience)
  // Far range: normal attenuation
  float closeUp = smoothstep(80.0, 5.0, dist) * 120.0;
  float normal = clamp(600.0 / max(dist, 1.0), 0.05, 4.0) * size;

  float finalSize = max(normal, closeUp);
  vSize = finalSize;
  gl_PointSize = clamp(finalSize, 0.5, 200.0);

  gl_Position = projectionMatrix * mvPosition;
}
