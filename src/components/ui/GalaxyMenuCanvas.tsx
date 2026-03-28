import { useRef, useEffect } from 'react';

// Shader inlined as string — bypasses vite-plugin-glsl which corrupts ?raw imports
const GALAXY_FRAG = `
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
  float f = 0.0, a = 1.0, s = 0.0;
  f += a * n01(p); p = fbmRot * p * 1.149; s += a; a *= 0.75;
  f += a * n01(p); p = fbmRot * p * 1.41;  s += a; a *= 0.75;
  f += a * n01(p); p = fbmRot * p * 1.51;  s += a; a *= 0.65;
  f += a * n01(p); p = fbmRot * p * 1.21;  s += a; a *= 0.35;
  f += a * n01(p); s += a;
  return f / s;
}
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float time = iTime * 0.1;
  vec2 xy = -1.0 + 2.0 * fragCoord.xy / iResolution.xy;
  // no fade — shader starts fully visible
  vec3 campos = vec3(500.0, 850.0, -cos((time - 1.4) / 2.0) * 2000.0);
  vec3 cw = normalize(-campos);
  vec3 cp = vec3(sin(0.34), cos(0.34), 0.0);
  vec3 cu = normalize(cross(cw, cp));
  vec3 cv = normalize(cross(cu, cw));
  vec3 rd = normalize(xy.x * cu + xy.y * cv + 1.6 * cw);
  vec3 light = normalize(-campos);
  float sundot = clamp(dot(light, rd), 0.0, 1.0);
  vec3 col = 0.6 * min(vec3(1.0), vec3(1.5, 1.2, 0.9) * pow(sundot, 100.0));
  col += 0.1 * vec3(0.6, 0.55, 0.5) * pow(sundot, 8.0);
  vec3 cpos = 1500.0 * rd + vec3(831.0 - time * 30.0, 321.0, 1000.0);
  col += vec3(0.04, 0.04, 0.05) * (fbmslow(cpos * 0.0035) - 0.4);
  cpos += vec3(831.0 - time * 33.0, 321.0, 999.0);
  col += vec3(0.03, 0.025, 0.04) * 8.0 * pow(fbmslow(cpos * 0.0045), 8.0);
  cpos += vec3(3831.0 - time * 20.0, 221.0, 999.0);
  col += vec3(0.02, 0.02, 0.03) * 5.0 * pow(fbmslow(cpos * 0.0025), 6.0);
  vec2 shift = vec2(time * 100.0, time * 180.0);
  vec4 sum = vec4(0.0);
  float c = campos.y / rd.y;
  vec3 cpos2 = campos - c * rd;
  float radius = length(cpos2.xz) / 1000.0;
  if (radius < 1.8) {
    for (int q = 6; q > -4; q--) {
      if (sum.w > 0.999) continue;
      float lc = (float(q) * 8.0 - campos.y) / rd.y;
      vec3 lp = campos + lc * rd;
      float see = dot(normalize(lp), normalize(campos));
      vec3 shine = mix(vec3(1.3, 1.2, 1.2), vec3(0.0), smoothstep(0.0, 1.0, see));
      float r = length(lp.xz) / 999.0;
      if (r > 1.0) continue;
      float rot = 3.0 * r - time;
      lp.xz = lp.xz * mat2(cos(rot), -sin(rot), sin(rot), cos(rot));
      lp += vec3(831.0 + shift.x, 321.0 + float(q) * mix(250.0, 50.0, r) - shift.x * 0.2, 1330.0 + shift.y);
      lp *= mix(0.0025, 0.0028, r);
      float alpha = smoothstep(0.50, 1.0, fbm(lp));
      alpha *= 1.3 * pow(smoothstep(1.0, 0.0, r), 0.3);
      vec3 dustcolor = mix(vec3(2.2, 2.1, 2.0), vec3(0.1, 0.1, 0.1), pow(r, 0.4));
      vec3 localcolor = mix(dustcolor, shine, alpha);
      float gstar = 2.0 * pow(n01(lp * 21.40), 22.0);
      float gholes = pow(n01(lp * 11.55), 14.0);
      localcolor += vec3(0.8, 0.7, 0.6) * gstar;
      localcolor -= gholes;
      alpha = (1.0 - sum.w) * alpha;
      sum += vec4(localcolor * alpha, alpha);
    }
  }
  float a2 = smoothstep(1.0 - radius * 0.5, 1.0, sum.w);
  sum.rgb /= sum.w + 0.0001;
  sum.rgb -= 0.2 * vec3(0.8, 0.75, 0.7) * pow(sundot, 10.0) * a2;
  sum.rgb += 0.2 * vec3(1.2, 1.2, 1.2) * pow(sundot, 5.0) * (1.0 - a2);
  col = mix(col, sum.rgb, sum.w);
  vec2 uv = fragCoord.xy / iResolution.xy;
  col *= vec3(0.5) + 0.25 * pow(100.0 * uv.x * uv.y * (1.0 - uv.x) * (1.0 - uv.y), 0.5);
  fragColor = vec4(col, 1.0);
}
`;

const VERT_SRC = `
attribute vec2 a_position;
void main() { gl_Position = vec4(a_position, 0.0, 1.0); }`;

const FRAG_SRC = `
precision mediump float;
uniform float iTime;
uniform vec2 iResolution;
${GALAXY_FRAG}
void main() { mainImage(gl_FragColor, gl_FragCoord.xy); }`;

const SCALE = 0.4;

function compile(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    console.error('[GalaxyMenu] shader error:', gl.getShaderInfoLog(s));
    gl.deleteShader(s);
    return null;
  }
  return s;
}

/**
 * Standalone WebGL canvas for the galaxy menu shader.
 * R3F Canvas does NOT exist when this renders — zero context conflicts.
 */
export function GalaxyMenuCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
    if (!gl) return;

    const vs = compile(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) return;

    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error('[GalaxyMenu] link error:', gl.getProgramInfoLog(prog));
      return;
    }
    gl.useProgram(prog);

    const buf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, 'a_position');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uTime = gl.getUniformLocation(prog, 'iTime');
    const uRes = gl.getUniformLocation(prog, 'iResolution');

    function resize() {
      const w = Math.floor(window.innerWidth * SCALE * devicePixelRatio);
      const h = Math.floor(window.innerHeight * SCALE * devicePixelRatio);
      canvas!.width = w;
      canvas!.height = h;
      gl!.viewport(0, 0, w, h);
    }
    resize();
    window.addEventListener('resize', resize);

    const t0 = performance.now();
    function frame() {
      gl!.uniform1f(uTime, (performance.now() - t0) / 1000 + 5);
      gl!.uniform2f(uRes, canvas!.width, canvas!.height);
      gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);
      rafRef.current = requestAnimationFrame(frame);
    }
    rafRef.current = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafRef.current);
      window.removeEventListener('resize', resize);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteBuffer(buf);
      // Note: don't call loseContext() — React StrictMode double-invokes effects
      // and the canvas reuses the same (now lost) context on remount.
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
    />
  );
}
