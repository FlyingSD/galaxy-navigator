// Procedural planet vertex shader
// Adapted from jsulpis/realtime-planet-shader (GPL-3.0)
precision highp float;

out vec3 vObjPosition;  // object-space position (noise sampling)
out vec3 vWorldNormal;  // world-space normal (lighting)
out vec3 vViewNormal;   // view-space normal (atmosphere limb)
out vec3 vWorldPos;     // world-space position (sun direction)

void main() {
  vObjPosition = position;
  vWorldNormal = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
  vViewNormal = normalize(normalMatrix * normal);
  vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
