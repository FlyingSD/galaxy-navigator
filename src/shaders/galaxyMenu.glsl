// Galaxy menu shader — based on Frank Hugenroth (nordlicht/bremen 2015)
// Changes: gradient noise (no grid), no stars, no purple fog, dimmer core

vec3 hash3(vec3 p) {
  p = vec3(
    dot(p, vec3(127.1, 311.7, 74.7)),
    dot(p, vec3(269.5, 183.3, 246.1)),
    dot(p, vec3(113.5, 271.9, 124.6))
  );
  return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
}

float gnoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(dot(hash3(i), f),
            dot(hash3(i + vec3(1,0,0)), f - vec3(1,0,0)), u.x),
        mix(dot(hash3(i + vec3(0,1,0)), f - vec3(0,1,0)),
            dot(hash3(i + vec3(1,1,0)), f - vec3(1,1,0)), u.x), u.y),
    mix(mix(dot(hash3(i + vec3(0,0,1)), f - vec3(0,0,1)),
            dot(hash3(i + vec3(1,0,1)), f - vec3(1,0,1)), u.x),
        mix(dot(hash3(i + vec3(0,1,1)), f - vec3(0,1,1)),
            dot(hash3(i + vec3(1,1,1)), f - vec3(1,1,1)), u.x), u.y),
    u.z);
}

float n01(vec3 p) { return gnoise3(p) * 0.5 + 0.5; }

mat3 fbmRot = mat3(0.00, 1.60, 1.20, -1.60, 0.72, -0.96, -1.20, -0.96, 1.28);

float fbmslow(vec3 p) {
  float f = 0.5000 * n01(p); p = fbmRot * p * 1.2;
  f += 0.2500 * n01(p); p = fbmRot * p * 1.3;
  f += 0.1666 * n01(p);
  return f;
}

float fbm(vec3 p) {
  float f = 0., a = 1., s = 0.;
  f += a * n01(p); p = fbmRot * p * 1.149; s += a; a *= .75;
  f += a * n01(p); p = fbmRot * p * 1.41;  s += a; a *= .75;
  f += a * n01(p); p = fbmRot * p * 1.51;  s += a; a *= .65;
  f += a * n01(p); p = fbmRot * p * 1.21;  s += a; a *= .35;
  f += a * n01(p); s += a;
  return f / s;
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float time = iTime * 0.1;
  vec2 xy = -1.0 + 2.0 * fragCoord.xy / iResolution.xy;

  float fade = min(1., time);

  vec3 campos = vec3(500.0, 850., -cos((time - 1.4) / 2.) * 2000.);
  vec3 camtar = vec3(0.);

  float roll = 0.34;
  vec3 cw = normalize(camtar - campos);
  vec3 cp = vec3(sin(roll), cos(roll), 0.0);
  vec3 cu = normalize(cross(cw, cp));
  vec3 cv = normalize(cross(cu, cw));
  vec3 rd = normalize(xy.x * cu + xy.y * cv + 1.6 * cw);

  vec3 light = normalize(vec3(0.) - campos);
  float sundot = clamp(dot(light, rd), 0.0, 1.0);

  // Galaxy center glow — dimmed from original
  vec3 col = 0.6 * min(vec3(1.0), vec3(1.5, 1.2, 0.9) * pow(sundot, 100.0));
  col += 0.1 * vec3(0.6, 0.55, 0.5) * pow(sundot, 8.0);

  // Background fog — dark subtle clouds, barely visible
  vec3 cpos = 1500. * rd + vec3(831.0 - time * 30., 321.0, 1000.0);
  col += vec3(0.04, 0.04, 0.05) * (fbmslow(cpos * 0.0035) - .4); // cool gray wisps

  cpos += vec3(831.0 - time * 33., 321.0, 999.);
  col += vec3(0.03, 0.025, 0.04) * 8.0 * pow(fbmslow(cpos * 0.0045), 8.0); // dim indigo patches

  cpos += vec3(3831.0 - time * 20., 221.0, 999.0);
  col += vec3(0.02, 0.02, 0.03) * 5.0 * pow(fbmslow(cpos * 0.0025), 6.0); // deep space dust

  // Clouds — spiral arms
  vec2 shift = vec2(time * 100.0, time * 180.0);
  vec4 sum = vec4(0, 0, 0, 0);
  float c = campos.y / rd.y;
  vec3 cpos2 = campos - c * rd;
  float radius = length(cpos2.xz) / 1000.0;

  if (radius < 1.8) {
    for (int q = 6; q > -4; q--) {
      if (sum.w > 0.999) continue;
      float c = (float(q) * 8. - campos.y) / rd.y;
      vec3 cpos = campos + c * rd;

      float see = dot(normalize(cpos), normalize(campos));
      vec3 shine = mix(vec3(1.3, 1.2, 1.2), vec3(0.), smoothstep(0.0, 1.0, see));

      float radius = length(cpos.xz) / 999.;
      if (radius > 1.0) continue;

      float rot = 3.00 * (radius) - time;
      cpos.xz = cpos.xz * mat2(cos(rot), -sin(rot), sin(rot), cos(rot));

      cpos += vec3(831.0 + shift.x, 321.0 + float(q) * mix(250.0, 50.0, radius) - shift.x * 0.2, 1330.0 + shift.y);
      cpos *= mix(0.0025, 0.0028, radius);

      float alpha = smoothstep(0.50, 1.0, fbm(cpos));
      alpha *= 1.3 * pow(smoothstep(1.0, 0.0, radius), 0.3);

      // White-hot at center → cool dust at edges
      vec3 dustcolor = mix(vec3(2.2, 2.1, 2.0), vec3(0.1, 0.1, 0.1), pow(radius, .4));
      vec3 localcolor = mix(dustcolor, shine, alpha);

      // Embedded glow + dark lanes
      float gstar = 2. * pow(n01(cpos * 21.40), 22.0);
      float gholes = 1. * pow(n01(cpos * 11.55), 14.0);
      localcolor += vec3(0.8, 0.7, 0.6) * gstar;
      localcolor -= gholes;

      alpha = (1.0 - sum.w) * alpha;
      sum += vec4(localcolor * alpha, alpha);
    }

  }

  float alpha = smoothstep(1. - radius * .5, 1.0, sum.w);
  sum.rgb /= sum.w + 0.0001;
  sum.rgb -= 0.2 * vec3(0.8, 0.75, 0.7) * pow(sundot, 10.0) * alpha;
  sum.rgb += 0.2 * vec3(1.2, 1.2, 1.2) * pow(sundot, 5.0) * (1.0 - alpha);

  col = mix(col, sum.rgb, sum.w);

  // Apply fade
  col *= fade;

  // Vignetting
  vec2 xy2 = fragCoord.xy / iResolution.xy;
  col *= vec3(.5) + 0.25 * pow(100.0 * xy2.x * xy2.y * (1.0 - xy2.x) * (1.0 - xy2.y), .5);

  fragColor = vec4(col, 1.0);
}
