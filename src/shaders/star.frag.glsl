
varying vec3 vColor;
varying float vSize;

uniform float u_opacity;
uniform sampler2D u_starTexture;

void main() {
  vec2 center = gl_PointCoord - vec2(0.5);
  float dist = length(center);

  if (dist > 0.5) discard;

  // Mathematical core — works great at any size
  float core = exp(-dist * dist * 80.0);

  // Glow halo for stars above vSize 5
  float isBright = smoothstep(5.0, 15.0, vSize);
  float glow = exp(-dist * dist * 6.0) * 0.55 * isBright;

  // For BRIGHT stars (vSize > 12): blend in the 4-ray sprite texture
  float useTexture = smoothstep(12.0, 20.0, vSize);
  vec4 texel = texture2D(u_starTexture, gl_PointCoord);
  float spriteAlpha = texel.r * 0.6 * useTexture;

  // Diffraction spikes from texture for very bright stars
  float isVeryBright = smoothstep(20.0, 40.0, vSize);
  spriteAlpha += texel.r * 0.4 * isVeryBright;

  // White-hot core for bright stars
  float coreWhite = core * smoothstep(15.0, 40.0, vSize) * 0.4;
  vec3 finalColor = mix(vColor, vec3(1.0), coreWhite);

  // Strong color saturation
  float lum = dot(finalColor, vec3(0.299, 0.587, 0.114));
  finalColor = mix(vec3(lum), finalColor, 2.0);

  float alpha = clamp(core + glow + spriteAlpha, 0.0, 1.0);

  finalColor *= 1.4;
  alpha *= u_opacity;

  gl_FragColor = vec4(finalColor * alpha, alpha);
}
