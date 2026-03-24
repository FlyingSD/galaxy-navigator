// ---------------------------------------------------------------------------
// LabSky — drei Sky background responsive to conditions
// ---------------------------------------------------------------------------

import { Sky } from '@react-three/drei'
import { useAtmosphereLabStore } from '../../stores/useAtmosphereLabStore'

export function LabSky() {
  const humidity = useAtmosphereLabStore((s) => s.input.humidity)

  // Higher humidity = more haze/turbidity
  const turbidity = 2 + (humidity / 100) * 8
  const mie = 0.005 + (humidity / 100) * 0.03

  return (
    <Sky
      distance={450000}
      sunPosition={[50, 30, 0]}
      turbidity={turbidity}
      rayleigh={1}
      mieCoefficient={mie}
      mieDirectionalG={0.8}
    />
  )
}
