// Gas planet vertex shader — adapted from CosmosJourneyer (AGPLv3)
// Ported from BabylonJS to Three.js

varying vec3 vPositionW;
varying vec3 vNormalW;
varying vec3 vUnitSamplePoint;
varying vec3 vPosition;

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vPositionW = worldPos.xyz;
  vNormalW = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
  vPosition = position;
  vUnitSamplePoint = normalize(position);

  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
