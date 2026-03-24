// Black hole with gravitational lensing and accretion disk
// Ported from Shadertoy (https://www.shadertoy.com/view/tsBXW3)
// Conversion: iResolution→uniform vec3, iTime→uniform float, iMouse removed,
//             iChannel0 replaced with procedural nebula, mainImage kept intact.

uniform vec3 iResolution;
uniform float iTime;

#define _Speed 3.0
#define _Steps 12.0
#define _Size 0.3

float hash(float x) { return fract(sin(x) * 152754.742); }
float hash(vec2 x) { return hash(x.x + hash(x.y)); }

float value(vec2 p, float f) {
  float bl = hash(floor(p * f + vec2(0., 0.)));
  float br = hash(floor(p * f + vec2(1., 0.)));
  float tl = hash(floor(p * f + vec2(0., 1.)));
  float tr = hash(floor(p * f + vec2(1., 1.)));
  vec2 fr = fract(p * f);
  fr = (3. - 2. * fr) * fr * fr;
  float b = mix(bl, br, fr.x);
  float t = mix(tl, tr, fr.x);
  return mix(b, t, fr.y);
}

vec4 background(vec3 ray) {
  vec2 uv = ray.xy;
  if (abs(ray.x) > 0.5) uv.x = ray.z;
  else if (abs(ray.y) > 0.5) uv.y = ray.z;

  float brightness = value(uv * 3., 100.);
  float color = value(uv * 2., 20.);
  brightness = pow(brightness, 256.);
  brightness = brightness * 100.;
  brightness = clamp(brightness, 0., 1.);
  vec3 stars = brightness * mix(vec3(1., .6, .2), vec3(.2, .6, 1), color);

  // Procedural nebula (replaces iChannel0 texture)
  float n1 = value(uv * 1.5, 4.);
  float n2 = value(uv * 3.0, 8.);
  float n3 = value(uv * 0.5, 2.);
  vec4 nebulae = vec4(n1 * 0.4, n2 * 0.15, n3 * 0.5, 1.0) * 0.2;
  nebulae *= nebulae;
  nebulae *= nebulae;

  nebulae.xyz += stars;
  return nebulae;
}

vec4 raymarchDisk(vec3 ray, vec3 zeroPos) {
  vec3 position = zeroPos;
  float lengthPos = length(position.xz);
  float dist = min(1., lengthPos * (1. / _Size) * 0.5) * _Size * 0.4 * (1. / _Steps) / abs(ray.y);
  position += dist * _Steps * ray * 0.5;

  vec2 deltaPos;
  deltaPos.x = -zeroPos.z * 0.01 + zeroPos.x;
  deltaPos.y = zeroPos.x * 0.01 + zeroPos.z;
  deltaPos = normalize(deltaPos - zeroPos.xz);

  float parallel = dot(ray.xz, deltaPos);
  parallel /= sqrt(lengthPos);
  parallel *= 0.5;
  float redShift = parallel + 0.3;
  redShift *= redShift;
  redShift = clamp(redShift, 0., 1.);

  float disMix = clamp((lengthPos - _Size * 2.) * (1. / _Size) * 0.24, 0., 1.);
  vec3 insideCol = mix(vec3(1.0, 0.8, 0.0), vec3(0.5, 0.13, 0.02) * 0.2, disMix);
  insideCol *= mix(vec3(0.4, 0.2, 0.1), vec3(1.6, 2.4, 4.0), redShift);
  insideCol *= 1.25;
  redShift += 0.12;
  redShift *= redShift;

  vec4 o = vec4(0.);

  for (float i = 0.; i < _Steps; i++) {
    position -= dist * ray;
    float intensity = clamp(1. - abs((i - 0.8) * (1. / _Steps) * 2.), 0., 1.);
    float lp = length(position.xz);
    float distMult = 1.;
    distMult *= clamp((lp - _Size * 0.75) * (1. / _Size) * 1.5, 0., 1.);
    distMult *= clamp((_Size * 10. - lp) * (1. / _Size) * 0.20, 0., 1.);
    distMult *= distMult;

    float u = lp + iTime * _Size * 0.3 + intensity * _Size * 0.2;

    vec2 xy;
    float rot = mod(iTime * _Speed, 8192.);
    xy.x = -position.z * sin(rot) + position.x * cos(rot);
    xy.y = position.x * sin(rot) + position.z * cos(rot);

    float x = abs(xy.x / xy.y);
    float angle = 0.02 * atan(x);

    const float f = 70.;
    float noise = value(vec2(angle, u * (1. / _Size) * 0.05), f);
    noise = noise * 0.66 + 0.33 * value(vec2(angle, u * (1. / _Size) * 0.05), f * 2.);

    float extraWidth = noise * 1. * (1. - clamp(i * (1. / _Steps) * 2. - 1., 0., 1.));
    float alpha = clamp(noise * (intensity + extraWidth) * ((1. / _Size) * 10. + 0.01) * dist * distMult, 0., 1.);

    vec3 col = 2. * mix(vec3(0.3, 0.2, 0.15) * insideCol, insideCol, min(1., intensity * 2.));
    o = clamp(vec4(col * alpha + o.rgb * (1. - alpha), o.a * (1. - alpha) + alpha), vec4(0.), vec4(1.));

    lp *= (1. / _Size);
    o.rgb += redShift * (intensity * 1. + 0.5) * (1. / _Steps) * 100. * distMult / (lp * lp);
  }

  o.rgb = clamp(o.rgb - 0.005, 0., 1.);
  return o;
}

void Rotate(inout vec3 vector, vec2 angle) {
  vector.yz = cos(angle.y) * vector.yz + sin(angle.y) * vec2(-1, 1) * vector.zy;
  vector.xz = cos(angle.x) * vector.xz + sin(angle.x) * vec2(-1, 1) * vector.zx;
}

void mainImage(out vec4 colOut, in vec2 fragCoord) {
  colOut = vec4(0.);

  vec2 fragCoordRot;
  fragCoordRot.x = fragCoord.x * 0.985 + fragCoord.y * 0.174;
  fragCoordRot.y = fragCoord.y * 0.985 - fragCoord.x * 0.174;
  fragCoordRot += vec2(-0.06, 0.12) * iResolution.xy;

  vec3 ray = normalize(vec3((fragCoordRot - iResolution.xy * .5) / iResolution.x, 1.));
  vec3 pos = vec3(0., 0.05, -0.5);
  vec2 angle = vec2(iTime * 0.05, 0.35 + 3.14);

  float dist = length(pos);
  Rotate(pos, angle);
  angle.xy -= min(.3 / dist, 3.14) * vec2(1, 0.5);
  Rotate(ray, angle);

  vec4 col = vec4(0.);
  vec4 glow = vec4(0.);
  vec4 outCol = vec4(100.);

  for (int disks = 0; disks < 20; disks++) {
    for (int h = 0; h < 6; h++) {
      float dotpos = dot(pos, pos);
      float invDist = inversesqrt(dotpos);
      float centDist = dotpos * invDist;
      float stepDist = 0.92 * abs(pos.y / ray.y);
      float farLimit = centDist * 0.5;
      float closeLimit = centDist * 0.1 + 0.05 * centDist * centDist * (1. / _Size);
      stepDist = min(stepDist, min(farLimit, closeLimit));

      float invDistSqr = invDist * invDist;
      float bendForce = stepDist * invDistSqr * _Size * 0.625;
      ray = normalize(ray - (bendForce * invDist) * pos);
      pos += stepDist * ray;

      glow += vec4(1.2, 1.1, 1, 1.0) * (0.01 * stepDist * invDistSqr * invDistSqr * clamp(centDist * 2. - 1.2, 0., 1.));
    }

    float dist2 = length(pos);

    if (dist2 < _Size * 0.1) {
      outCol = vec4(col.rgb * col.a + glow.rgb * (1. - col.a), 1.);
      break;
    } else if (dist2 > _Size * 1000.) {
      vec4 bg = background(ray);
      outCol = vec4(col.rgb * col.a + bg.rgb * (1. - col.a) + glow.rgb * (1. - col.a), 1.);
      break;
    } else if (abs(pos.y) <= _Size * 0.002) {
      vec4 diskCol = raymarchDisk(ray, pos);
      pos.y = 0.;
      pos += abs(_Size * 0.001 / ray.y) * ray;
      col = vec4(diskCol.rgb * (1. - col.a) + col.rgb, col.a + diskCol.a * (1. - col.a));
    }
  }

  if (outCol.r == 100.)
    outCol = vec4(col.rgb + glow.rgb * (col.a + glow.a), 1.);

  outCol.rgb = pow(outCol.rgb, vec3(0.6));
  colOut = outCol;
}

void main() {
  mainImage(gl_FragColor, gl_FragCoord.xy);
}
