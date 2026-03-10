
varying vec2 vUv;

void main() {
  vUv = uv;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  // Push to far plane — always visible regardless of camera far setting.
  // 0.9999 = just inside far, behind stars (0.999) and all solid geometry.
  gl_Position.z = gl_Position.w * 0.9999;
}
