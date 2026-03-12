
varying vec3 vColor;
varying float vSize;

uniform float u_opacity;

void main() {
  vec2 center = gl_PointCoord - vec2(0.5);
  float dist = length(center);

  if (dist > 0.5) discard;

  // How "close" is this star (large vSize = close to camera)
  float isClose = smoothstep(20.0, 80.0, vSize);

  // --- Core + Glow (always) ---
  float core = exp(-dist * dist * 40.0);
  float glow = exp(-dist * dist * 8.0) * 0.5;

  // --- Diffraction spikes (only when close) ---
  float angle = atan(center.y, center.x);
  float spikes = pow(abs(cos(angle * 2.0)), 40.0);
  float spikeGlow = spikes * exp(-dist * 3.0) * 0.4 * isClose;

  // --- White-hot core when close (overexposed center) ---
  vec3 coreColor = mix(vColor, vec3(1.0), smoothstep(0.15, 0.0, dist) * isClose);

  float alpha = clamp(core + glow + spikeGlow, 0.0, 1.0);
  alpha *= u_opacity;

  gl_FragColor = vec4(coreColor * alpha, alpha);
}
