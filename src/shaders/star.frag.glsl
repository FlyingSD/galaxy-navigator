
varying vec3 vColor;
varying float vSize;

uniform float u_opacity;

void main() {
  vec2 center = gl_PointCoord - vec2(0.5);
  float dist = length(center);

  if (dist > 0.5) discard;

  // Sharp pinpoint core
  float core = exp(-dist * dist * 80.0);

  // Glow halo — starts at vSize 5 (interactive threshold), full at 15
  float isBright = smoothstep(5.0, 15.0, vSize);
  float glow = exp(-dist * dist * 6.0) * 0.55 * isBright;

  // Diffraction spikes for very bright stars (vSize > 15)
  float isVeryBright = smoothstep(15.0, 30.0, vSize);
  float angle = atan(center.y, center.x);
  float spikes = pow(abs(cos(angle * 2.0)), 40.0);
  float spikeGlow = spikes * exp(-dist * 2.5) * 0.45 * isVeryBright;

  // White-hot core for bright stars — makes them stand out from background
  float coreWhite = core * smoothstep(8.0, 25.0, vSize) * 0.6;
  vec3 finalColor = mix(vColor, vec3(1.0), coreWhite);

  // Strong color saturation — reds/blues unmistakable
  float lum = dot(finalColor, vec3(0.299, 0.587, 0.114));
  finalColor = mix(vec3(lum), finalColor, 1.7);

  float alpha = clamp(core + glow + spikeGlow, 0.0, 1.0);

  // Brightness boost — bypass tone mapping, full punch
  finalColor *= 1.4;

  alpha *= u_opacity;

  gl_FragColor = vec4(finalColor * alpha, alpha);
}
