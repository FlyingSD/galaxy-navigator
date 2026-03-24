// ---------------------------------------------------------------------------
// PrecipitationParticles — rain/snow falling via drei Points
// ---------------------------------------------------------------------------

import { useRef, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { Points, PointMaterial } from '@react-three/drei'
import { useAtmosphereLabStore } from '../../stores/useAtmosphereLabStore'

// Module-level scratch (no allocations in useFrame)
const MAX_PARTICLES = 200
const COLUMN_HALF = 2

export function PrecipitationParticles() {
  const output = useAtmosphereLabStore((s) => s.output)
  const positionsRef = useRef<Float32Array>(null)

  const count = Math.min(MAX_PARTICLES, Math.floor(output.precipRate * 40))

  const positions = useMemo(() => {
    const arr = new Float32Array(MAX_PARTICLES * 3)
    const cloudBase = Math.min(output.lcl / 1000, 14)
    for (let i = 0; i < MAX_PARTICLES; i++) {
      arr[i * 3] = (Math.random() - 0.5) * COLUMN_HALF * 2
      arr[i * 3 + 1] = Math.random() * cloudBase
      arr[i * 3 + 2] = (Math.random() - 0.5) * COLUMN_HALF * 2
    }
    positionsRef.current = arr
    return arr
  }, [output.lcl])

  // Animate falling
  useFrame(() => {
    const arr = positionsRef.current
    if (!arr || count === 0) return

    const cloudBase = Math.min(output.lcl / 1000, 14)
    const isSnow = output.precipType === 'snow'
    const speed = isSnow ? 0.02 : 0.12

    for (let i = 0; i < count; i++) {
      arr[i * 3 + 1] -= speed

      // Snow drifts sideways
      if (isSnow) {
        arr[i * 3] += Math.sin(arr[i * 3 + 1] * 3 + i) * 0.005
      }

      // Reset to cloud base when hitting ground
      if (arr[i * 3 + 1] < 0) {
        arr[i * 3] = (Math.random() - 0.5) * COLUMN_HALF * 2
        arr[i * 3 + 1] = cloudBase
        arr[i * 3 + 2] = (Math.random() - 0.5) * COLUMN_HALF * 2
      }
    }
  })

  if (count === 0) return null

  const isSnow = output.precipType === 'snow'
  const color = isSnow ? '#ffffff' : '#88bbff'
  const size = isSnow ? 0.12 : 0.05

  return (
    <Points positions={positions} stride={3} limit={MAX_PARTICLES}>
      <PointMaterial
        transparent
        color={color}
        size={size}
        sizeAttenuation
        depthWrite={false}
        opacity={0.8}
      />
    </Points>
  )
}
