uniform float uTime;
uniform vec3 uColor;
uniform float uDepth;

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewDir;

void main() {
  // ── Fresnel — bright edges, color fills toward center ──
  float rim = 1.0 - abs(dot(vNormal, vViewDir));
  float edgeGlow = pow(rim, 1.2);       // broad — fills most of sphere
  float sharpEdge = pow(rim, 3.0);      // tight — only the very edge

  // ── Grid lines ────────────────────────────────────────
  float density = 12.0 + uDepth * 6.0;
  float latLine = abs(fract(vUv.y * density) - 0.5) * 2.0;
  float lonLine = abs(fract(vUv.x * density * 2.0) - 0.5) * 2.0;
  float grid = smoothstep(0.95, 0.99, latLine) + smoothstep(0.95, 0.99, lonLine);
  grid *= 0.08;

  // ── Scanlines ─────────────────────────────────────────
  float scan = smoothstep(0.4, 0.5, sin(vUv.y * (80.0 + uDepth * 20.0) + uTime * 0.3));
  scan *= 0.03;

  // ── Color fill — strong at edges, fading toward center ─
  // edgeGlow gives broad color wash (like the reference image)
  // Center gets a darker tint of the same color
  vec3 centerColor = uColor * 0.08;     // dark tinted center
  vec3 edgeColor = uColor * 0.6;        // bright saturated edges
  vec3 fill = mix(centerColor, edgeColor, edgeGlow);

  // ── Grid + scanlines on top ───────────────────────────
  vec3 gridColor = uColor * grid * 1.2;
  vec3 scanColor = uColor * scan;

  // ── Sharp rim highlight (white-ish, very edge only) ───
  vec3 rimHighlight = (uColor + vec3(0.3)) * sharpEdge * 0.4;

  vec3 final = fill + gridColor + scanColor + rimHighlight;

  // Alpha: opaque overall, slightly more at edges
  float alpha = 0.88 + sharpEdge * 0.12;

  gl_FragColor = vec4(final, alpha);
}
