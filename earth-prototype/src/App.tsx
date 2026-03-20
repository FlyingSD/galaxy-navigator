import { Canvas } from '@react-three/fiber'
import { Suspense } from 'react'
import { EarthDetail } from './components/EarthDetail'
import { EarthHUD } from './components/EarthHUD'
import { useEscapeHandler } from './hooks/useEscapeHandler'

export function App() {
  useEscapeHandler()

  return (
    <>
      <Canvas
        camera={{ position: [0, 0, 4e7], fov: 60, near: 0.1, far: 1e11 }}
        gl={{ antialias: true, alpha: false }}
        style={{ filter: 'saturate(1.6) contrast(1.2) brightness(0.95)' }}
      >
        <Suspense fallback={null}>
          <EarthDetail />
        </Suspense>
      </Canvas>
      <EarthHUD />
    </>
  )
}
