// Nebula volume vertex shader — object space
// Passes local position + camera in object space to fragment

varying vec3 v_localPos;
varying vec3 v_cameraLocal;

void main() {
  v_localPos = position; // local coords (-radius..+radius)
  // Camera position in object space (built-in cameraPosition is world space)
  v_cameraLocal = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
