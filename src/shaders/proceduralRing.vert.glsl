// Procedural ring vertex shader — passes UV to fragment
// Based on Cosmos Journeyer (AGPL-3.0) by Barthélemy Paléologue

varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
