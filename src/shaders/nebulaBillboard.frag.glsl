// Nebula billboard fragment shader
// Soft radial glow with color tinting

precision highp float;

varying vec3 v_color;
varying float v_brightness;

void main() {
  // gl_PointCoord: 0..1 within the point sprite
  vec2 center = gl_PointCoord - vec2(0.5);
  float dist = length(center) * 2.0; // 0 at center, 1 at edge

  // Soft gaussian-like falloff — boosted for visibility at distance
  float alpha = exp(-dist * dist * 2.5) * v_brightness * 1.5;

  // Discard fully transparent pixels
  if (alpha < 0.005) discard;

  gl_FragColor = vec4(v_color * alpha, alpha);
}
