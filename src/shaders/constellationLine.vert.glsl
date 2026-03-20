// Constellation line vertex shader — projects star positions onto sky sphere
// Replaces per-frame JS loop with GPU-parallel computation

uniform vec3 u_worldOffset;
uniform float u_skyRadius;

attribute vec3 starPosition; // real 3D star position (HYG catalog)

void main() {
  // Direction from camera to star
  vec3 dir = starPosition - u_worldOffset;
  float len = length(dir);

  // Normalize to sky sphere radius (same math as the JS version)
  vec3 projected = len > 0.001 ? dir * (u_skyRadius / len) : vec3(0.0);

  gl_Position = projectionMatrix * modelViewMatrix * vec4(projected, 1.0);
}
