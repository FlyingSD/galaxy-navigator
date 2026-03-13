
varying vec3 vColor;
varying float vSize;

uniform float u_opacity;

void main() {
  vec2 center = gl_PointCoord - vec2(0.5);
  float dist = length(center);

  if (dist > 0.5) discard;

  // Sharp bright core — tight gaussian
  float core = exp(-dist * dist * 80.0);

  // Subtle glow only for bright stars (vSize > 4)
  float isBright = smoothstep(4.0, 8.0, vSize);
  float glow = exp(-dist * dist * 12.0) * 0.3 * isBright;

  // Diffraction spikes for very bright stars (vSize > 8)
  float isVeryBright = smoothstep(8.0, 14.0, vSize);
  float angle = atan(center.y, center.x);
  float spikes = pow(abs(cos(angle * 2.0)), 60.0);
  float spikeGlow = spikes * exp(-dist * 4.0) * 0.25 * isVeryBright;

  // White-hot center for bright stars
  vec3 finalColor = mix(vColor, vec3(1.0), core * isBright * 0.5);

  float alpha = clamp(core + glow + spikeGlow, 0.0, 1.0);
  alpha *= u_opacity;

  gl_FragColor = vec4(finalColor * alpha, alpha);
}
