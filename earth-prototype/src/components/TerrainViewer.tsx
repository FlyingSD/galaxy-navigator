// ---------------------------------------------------------------------------
// TerrainViewer — vanilla Three.js canvas with 3d-tiles-renderer globe
// Shows OSM satellite tiles with GlobeControls, centered on selected country.
// Completely separate from the R3F Canvas.
// ---------------------------------------------------------------------------

import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { TilesRenderer, GlobeControls, WGS84_ELLIPSOID } from '3d-tiles-renderer/three'
import { XYZTilesPlugin, TilesFadePlugin } from '3d-tiles-renderer/plugins'
import { useEarthStore } from '../stores/useEarthStore'

// Default camera altitude above the ellipsoid surface (meters)
const DEFAULT_HEIGHT = 400_000
// Country zoom height
const COUNTRY_HEIGHT = 150_000

export function TerrainViewer() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  // Capture initial values at mount time — viewer manages its own lifecycle
  const initialRef = useRef(() => {
    const s = useEarthStore.getState()
    const code = s.terrainCountryCode
    const data = code != null
      ? (s.countryDataCache.get(code) ?? s.selectedCountryData)
      : null
    return { code, data }
  })

  useEffect(() => {
    const canvas = canvasRef.current
    if (canvas == null) return

    // ---- Renderer ----
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
    })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(window.innerWidth, window.innerHeight)
    renderer.setClearColor(0x111122)
    renderer.sortObjects = true

    // ---- Scene + Camera ----
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(
      60,
      window.innerWidth / window.innerHeight,
      1,
      1e8,
    )

    // ---- Ambient + Directional light (simple sky substitute) ----
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6)
    scene.add(ambientLight)
    const sunLight = new THREE.DirectionalLight(0xffffff, 1.4)
    sunLight.position.set(1e7, 1e7, 1e7)
    scene.add(sunLight)

    // ---- Simple sky gradient (hemisphere) ----
    const hemiLight = new THREE.HemisphereLight(0x87ceeb, 0x444444, 0.5)
    scene.add(hemiLight)

    // ---- Background color ramp (deep space to sky) ----
    scene.background = new THREE.Color(0x0a0a1a)

    // ---- TilesRenderer with XYZ OSM tiles ----
    const tiles = new TilesRenderer()
    tiles.registerPlugin(
      new XYZTilesPlugin({
        url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
        shape: 'ellipsoid',
        useRecommendedSettings: true,
      }),
    )
    tiles.registerPlugin(new TilesFadePlugin({ fadeDuration: 300 }))

    // Camera registration
    tiles.setCamera(camera)
    tiles.setResolutionFromRenderer(camera, renderer)
    scene.add(tiles.group)

    // ---- GlobeControls ----
    const controls = new GlobeControls(scene, camera, canvas, tiles)
    controls.enableDamping = true
    controls.dampingFactor = 0.15

    // ---- Position camera over the selected country ----
    const { code: initCode, data: initData } = initialRef.current()
    const lat = initData?.latlng?.[0] ?? 42.7
    const lon = initData?.latlng?.[1] ?? 25.5
    const height = initCode != null ? COUNTRY_HEIGHT : DEFAULT_HEIGHT

    const latRad = THREE.MathUtils.degToRad(lat)
    const lonRad = THREE.MathUtils.degToRad(lon)

    // Compute camera ECEF position from lat/lon/height
    const cameraPos = new THREE.Vector3()
    WGS84_ELLIPSOID.getCartographicToPosition(latRad, lonRad, height, cameraPos)
    camera.position.copy(cameraPos)

    // Look toward the surface below
    const surfacePos = new THREE.Vector3()
    WGS84_ELLIPSOID.getCartographicToPosition(latRad, lonRad, 0, surfacePos)
    camera.lookAt(surfacePos)
    camera.updateMatrixWorld()

    // ---- Animation loop ----
    let frameId = 0
    let lastTime = performance.now()

    function animate() {
      frameId = requestAnimationFrame(animate)

      const now = performance.now()
      const dt = (now - lastTime) / 1000
      lastTime = now

      controls.update(dt)
      tiles.update()
      renderer.render(scene, camera)
    }

    animate()

    // ---- Resize handler ----
    function onResize() {
      const w = window.innerWidth
      const h = window.innerHeight
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
      tiles.setResolutionFromRenderer(camera, renderer)
    }

    window.addEventListener('resize', onResize)

    // ---- Cleanup (CRITICAL for VRAM) ----
    return () => {
      window.removeEventListener('resize', onResize)
      cancelAnimationFrame(frameId)

      controls.dispose()

      // Dispose all tile geometry/materials/textures
      tiles.dispose()

      // Dispose scene children
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose()
          const mat = obj.material
          if (Array.isArray(mat)) {
            mat.forEach((m) => disposeMaterial(m))
          } else if (mat != null) {
            disposeMaterial(mat)
          }
        }
      })

      renderer.dispose()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once on mount
  }, [])

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
        zIndex: 20,
      }}
    />
  )
}

// ---------------------------------------------------------------------------
// Helper: dispose a material and its textures
// ---------------------------------------------------------------------------
function disposeMaterial(mat: THREE.Material): void {
  const m = mat as unknown as Record<string, unknown>
  for (const key of Object.keys(m)) {
    const val = m[key]
    if (val instanceof THREE.Texture) {
      val.dispose()
    }
  }
  mat.dispose()
}
