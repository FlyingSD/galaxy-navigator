// Nebula billboard vertex shader
// Each nebula is a point sprite with size based on angular diameter

attribute float a_size;
attribute vec3 a_color;
attribute float a_brightness;

varying vec3 v_color;
varying float v_brightness;

void main() {
  v_color = a_color;
  v_brightness = a_brightness;

  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  // Size in pixels: physical size / distance (perspective)
  float dist = -mvPosition.z;
  // Point size: a_size is visual radius in scene units
  // Convert to screen pixels via perspective
  gl_PointSize = a_size * 800.0 / max(dist, 1.0);
  // Clamp: at least 8px (always visible as a glow), at most 800px
  gl_PointSize = clamp(gl_PointSize, 8.0, 800.0);

  gl_Position = projectionMatrix * mvPosition;
}
