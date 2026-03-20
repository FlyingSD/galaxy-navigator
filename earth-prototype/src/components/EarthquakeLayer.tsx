// ---------------------------------------------------------------------------
// EarthquakeLayer — seismic wave rings on a sphere shell
// ---------------------------------------------------------------------------
// ONE sphere slightly above the globe surface with a custom shader.
// The shader draws animated rings based on angular distance from each
// earthquake epicenter. Rings follow the globe curvature perfectly.
// Earthquake data passed via DataTexture (supports hundreds of quakes).
// ---------------------------------------------------------------------------

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { WGS84_RADIUS } from '3d-tiles-renderer/core'
import { useEarthStore } from '../stores/useEarthStore'
import { fetchEarthquakes } from '../lib/earthDataService'

const SURFACE_OFFSET = WGS84_RADIUS * 1.004
const REFRESH_MS = 300_000
const MAX_QUAKES = 128 // DataTexture width
const RING_CYCLE_SEC = 30.0 // seconds per animation cycle

// ---------------------------------------------------------------------------
// Shader: draws rings on sphere based on angular distance to epicenters
// ---------------------------------------------------------------------------

const vertShader = /* glsl */ `
varying vec3 vWorldPos;
varying vec3 vNormal;

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  vNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`

const fragShader = /* glsl */ `
uniform sampler2D uQuakeData;  // RGBA float: x=lat(rad), y=lon(rad), z=magnitude, w=phase
uniform int uQuakeCount;
uniform float uTime;

varying vec3 vWorldPos;
varying vec3 vNormal;

const float PI = 3.14159265359;
const float MAX_RING_ANGLE = 0.35; // ~20 degrees in radians

// Convert lat/lon (radians) to unit sphere direction (GEO frame: Z-up)
vec3 latLonToDir(float lat, float lon) {
  return vec3(
    cos(lat) * cos(lon),
    cos(lat) * sin(lon),
    sin(lat)
  );
}

void main() {
  // Fragment direction from globe center
  vec3 fragDir = normalize(vWorldPos);

  vec3 totalColor = vec3(0.0);
  float totalAlpha = 0.0;

  for (int i = 0; i < 128; i++) {
    if (i >= uQuakeCount) break;

    // Read quake data from texture (1D: pixel i)
    vec4 data = texelFetch(uQuakeData, ivec2(i, 0), 0);
    float lat = data.x;
    float lon = data.y;
    float mag = data.z;
    float phase = data.w;

    // Epicenter direction
    vec3 epicDir = latLonToDir(lat, lon);

    // Angular distance (great circle) between fragment and epicenter
    float angDist = acos(clamp(dot(fragDir, epicDir), -1.0, 1.0));

    // Normalized distance (0 = epicenter, 1 = max ring radius)
    float normDist = angDist / MAX_RING_ANGLE;
    if (normDist > 1.2) continue; // skip far fragments early

    // Animation progress (cycling 0→1)
    float progress = fract(uTime / ${RING_CYCLE_SEC.toFixed(1)} + phase);

    // Ring width based on magnitude
    float ringWidth = 0.025 + mag * 0.004;

    // P-wave (fast)
    float pWave = progress;
    float pRing = smoothstep(pWave - ringWidth, pWave, normDist)
                * smoothstep(pWave + ringWidth, pWave, normDist);

    // S-wave (slower)
    float sWave = progress * 0.56;
    float sRing = smoothstep(sWave - ringWidth * 1.5, sWave, normDist)
                * smoothstep(sWave + ringWidth * 1.5, sWave, normDist);

    // Surface wave (slowest)
    float surfWave = progress * 0.44;
    float surfRing = smoothstep(surfWave - ringWidth * 2.0, surfWave, normDist)
                   * smoothstep(surfWave + ringWidth * 2.0, surfWave, normDist);

    float ring = pRing * 1.0 + sRing * 0.6 + surfRing * 0.3;

    // Fade as ring expands — stronger fade for a cleaner look
    float fade = pow(1.0 - smoothstep(0.0, 0.85, progress), 1.5);

    // Epicenter glow — bright saturated core
    float epicenter = smoothstep(0.06, 0.0, normDist);

    // Distance-based saturation: vivid at center, desaturated at edges
    float saturation = 1.0 - normDist * 0.7;

    // Depth-based color: shallow=blood red, deep=cyan-white (visible over ocean)
    float depthT = fract(phase * 100.0);
    vec3 warmColor = vec3(0.8, 0.0, 0.0);   // dark blood red — no pink
    vec3 coolColor = vec3(0.2, 0.9, 1.0);   // cyan — stands out over blue ocean
    vec3 baseColor = mix(warmColor, coolColor, depthT);

    // At edges: slightly dimmer but still saturated
    vec3 color = baseColor * (0.6 + 0.4 * saturation);

    // Strong alpha values for dramatic look
    float epicAlpha = epicenter * (0.9 + mag * 0.1);
    float ringAlpha = ring * fade * (0.5 + mag * 0.08);
    float alpha = epicAlpha + ringAlpha;

    // Epicenter: bright core matching base color (not white — avoids pink)
    vec3 hotCore = baseColor * 2.0;
    vec3 finalColor = mix(color, hotCore, epicenter);

    totalColor += finalColor * alpha;
    totalAlpha += alpha;
  }

  if (totalAlpha < 0.005) discard;

  totalAlpha = min(totalAlpha, 0.85);
  gl_FragColor = vec4(totalColor, totalAlpha);
}
`

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function EarthquakeLayer() {
  const show = useEarthStore((s) => s.showEarthquakes)
  const earthquakes = useEarthStore((s) => s.earthquakes)
  const matRef = useRef<THREE.ShaderMaterial>(null)

  // Fetch data
  useEffect(() => {
    if (!show) return
    let cancelled = false
    const load = () => {
      void fetchEarthquakes().then((q) => {
        if (!cancelled) useEarthStore.getState().setEarthquakes(q)
      })
    }
    load()
    const id = setInterval(load, REFRESH_MS)
    return () => { cancelled = true; clearInterval(id) }
  }, [show])

  // Sphere geometry (slightly above globe)
  const geometry = useMemo(() => {
    const geo = new THREE.SphereGeometry(SURFACE_OFFSET, 128, 64)
    return geo
  }, [])

  // DataTexture with earthquake data
  const { dataTexture, quakeCount } = useMemo(() => {
    const count = Math.min(earthquakes.length, MAX_QUAKES)
    // RGBA float: lat(rad), lon(rad), magnitude, phase+depth
    const data = new Float32Array(MAX_QUAKES * 4)
    const now = Date.now()

    for (let i = 0; i < count; i++) {
      const q = earthquakes[i]
      const depthRatio = Math.min(1, Math.max(0, q.depth / 300))
      // Phase offset based on earthquake time (so they don't all pulse in sync)
      const timeFrac = ((now - q.time) / 1000 / RING_CYCLE_SEC) % 1
      // Encode depth into phase fractional: phase = timeFrac + depthRatio/100
      const phaseWithDepth = timeFrac + depthRatio * 0.01

      data[i * 4 + 0] = q.lat * (Math.PI / 180) // lat in radians
      data[i * 4 + 1] = q.lng * (Math.PI / 180) // lon in radians
      data[i * 4 + 2] = q.magnitude
      data[i * 4 + 3] = phaseWithDepth
    }

    const tex = new THREE.DataTexture(data, MAX_QUAKES, 1, THREE.RGBAFormat, THREE.FloatType)
    tex.needsUpdate = true

    return { dataTexture: tex, quakeCount: count }
  }, [earthquakes])

  // Shader material
  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      vertexShader: vertShader,
      fragmentShader: fragShader,
      uniforms: {
        uQuakeData: { value: dataTexture },
        uQuakeCount: { value: quakeCount },
        uTime: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      blending: THREE.AdditiveBlending,
    })
  }, [dataTexture, quakeCount])

  // Keep ref for useFrame
  useEffect(() => {
    matRef.current = material
  }, [material])

  // Update time uniform
  useFrame(({ clock }) => {
    if (matRef.current) {
      matRef.current.uniforms.uTime.value = clock.elapsedTime
    }
  })

  // Cleanup
  useEffect(() => () => {
    geometry.dispose()
    material.dispose()
    dataTexture.dispose()
  }, [geometry, material, dataTexture])

  if (!show || quakeCount === 0) return null

  return <mesh geometry={geometry} material={material} renderOrder={200} />
}
