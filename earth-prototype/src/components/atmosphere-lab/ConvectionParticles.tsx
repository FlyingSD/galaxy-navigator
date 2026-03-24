// ---------------------------------------------------------------------------
// ConvectionParticles — rising thermal bubbles via drei Points
// ---------------------------------------------------------------------------

import { useRef, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { Points, PointMaterial } from '@react-three/drei'
import { useAtmosphereLabStore } from '../../stores/useAtmosphereLabStore'

const MAX_PARTICLES = 80
const COLUMN_HALF = 1.5

export function ConvectionParticles() {
  const output = useAtmosphereLabStore((s) => s.output)
  const positionsRef = useRef<Float32Array>(null)

  const strength = output.convectionStrength
  const count = Math.floor(strength * MAX_PARTICLES)

  const positions = useMemo(() => {
    const arr = new Float32Array(MAX_PARTICLES * 3)
    const maxY = Math.min(output.lcl / 1000, 14)
    for (let i = 0; i < MAX_PARTICLES; i++) {
      arr[i * 3] = (Math.random() - 0.5) * COLUMN_HALF * 2
      arr[i * 3 + 1] = Math.random() * maxY
      arr[i * 3 + 2] = (Math.random() - 0.5) * COLUMN_HALF * 2
    }
    positionsRef.current = arr
    return arr
  }, [output.lcl])

  useFrame(() => {
    const arr = positionsRef.current
    if (!arr || count === 0) return

    const maxY = Math.min(output.lcl / 1000, 14)
    const speed = strength * 0.06

    for (let i = 0; i < count; i++) {
      arr[i * 3 + 1] += speed
      // Slight horizontal drift
      arr[i * 3] += Math.sin(arr[i * 3 + 1] * 2 + i * 0.7) * 0.003

      // Reset to ground when reaching cloud base
      if (arr[i * 3 + 1] > maxY) {
        arr[i * 3] = (Math.random() - 0.5) * COLUMN_HALF * 2
        arr[i * 3 + 1] = 0.1
        arr[i * 3 + 2] = (Math.random() - 0.5) * COLUMN_HALF * 2
      }
    }
  })

  if (count < 3) return null

  return (
    <Points positions={positions} stride={3} limit={MAX_PARTICLES}>
      <PointMaterial
        transparent
        color="#ff8833"
        size={0.08}
        sizeAttenuation
        depthWrite={false}
        opacity={0.6}
        blending={2} // AdditiveBlending
      />
    </Points>
  )
}
