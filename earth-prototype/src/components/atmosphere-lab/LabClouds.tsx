// ---------------------------------------------------------------------------
// LabClouds — drei Cloud instances at LCL altitude
// ---------------------------------------------------------------------------

import { Clouds, Cloud } from '@react-three/drei'
import { useAtmosphereLabStore } from '../../stores/useAtmosphereLabStore'

export function LabClouds() {
  const output = useAtmosphereLabStore((s) => s.output)

  if (output.cloudType === 'none' || output.cloudCoverage < 0.05) return null

  // Cloud Y position = LCL in km (scene units = km)
  const cloudY = Math.min(output.lcl / 1000, 14)
  const opacity = output.cloudCoverage

  // Cloud shape by type
  const isCb = output.cloudType === 'cumulonimbus'
  const isStratus = output.cloudType === 'stratus'

  const bounds: [number, number, number] = isCb
    ? [2, 4, 2] // tall tower
    : isStratus
      ? [4, 0.5, 4] // wide flat
      : [2, 1.5, 2] // puffy cumulus

  const volume = isCb ? 10 : isStratus ? 4 : 6
  const color = isCb ? '#666666' : '#ffffff'
  const segments = 15

  return (
    <Clouds limit={100}>
      <Cloud
        position={[0, cloudY, 0]}
        opacity={opacity}
        speed={0.2}
        bounds={bounds}
        volume={volume}
        color={color}
        segments={segments}
        fade={8}
      />
      {/* Second cloud for coverage */}
      {output.cloudCoverage > 0.5 && (
        <Cloud
          position={[1.5, cloudY + 0.3, -0.5]}
          opacity={opacity * 0.7}
          speed={0.15}
          bounds={bounds}
          volume={volume * 0.7}
          color={color}
          segments={segments}
          fade={8}
        />
      )}
    </Clouds>
  )
}
