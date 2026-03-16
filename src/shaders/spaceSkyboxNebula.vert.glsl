// Vertex shader for procedural nebula cubemap faces
// Passes world-space position to the fragment shader

uniform mat4 uModel;
uniform mat4 uView;
uniform mat4 uProjection;

attribute vec3 aPosition;
varying vec3 vWorldPos;

void main() {
  gl_Position = uProjection * uView * uModel * vec4(aPosition, 1.0);
  vWorldPos = (uModel * vec4(aPosition, 1.0)).xyz;
}
