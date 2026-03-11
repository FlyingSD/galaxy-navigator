
varying vec3 vColor;
varying float vSize;

uniform float u_opacity;

void main() {
  vec2 center = gl_PointCoord - vec2(0.5);
  float dist = length(center);

  if (dist > 0.5) discard;

  // Dual Gaussian: tight core + soft halo
  float core = exp(-dist * dist * 40.0);
  float glow = exp(-dist * dist * 8.0) * 0.5;
  float alpha = clamp(core + glow, 0.0, 1.0);

  alpha *= u_opacity;

  gl_FragColor = vec4(vColor * alpha, alpha);
}
