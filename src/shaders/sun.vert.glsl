// Procedural star vertex shader — ported from CosmosJourneyer (AGPL-3.0)
precision highp float;

varying vec3 vPosition;
varying vec3 vUnitSamplePoint;
varying vec3 vNormal;

void main() {
  vPosition = position;
  vUnitSamplePoint = normalize(position);
  vNormal = normalize(normalMatrix * normal);

  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
