
varying float vMag;
varying vec3 vColor;
varying float vSize;

uniform float u_opacity;

void main() {
  vec2 center = gl_PointCoord - vec2(0.5);
  float dist = length(center) * 2.0; // 0 at center, 1 at edge

  if (dist > 1.0) discard;

  // Dual Gaussian: tight core + soft halo
  float core = exp(-dist * dist * 8.0);
  float glow = exp(-dist * dist * 2.0) * 0.4;
  float alpha = clamp(core + glow, 0.0, 1.0);

  // Dim stars fade at edges
  float brightnessFactor = clamp(1.0 - vMag / 7.0, 0.1, 1.0);
  alpha *= brightnessFactor * u_opacity;

  gl_FragColor = vec4(vColor, alpha);
}
