varying float vAlpha;

uniform vec3 u_color;

void main() {
  // White-hot at head, colored at tail
  vec3 col = mix(u_color, vec3(1.0), vAlpha * 0.6);

  // Quadratic falloff for natural fade
  float a = vAlpha * vAlpha;

  gl_FragColor = vec4(col * a, a);
}
