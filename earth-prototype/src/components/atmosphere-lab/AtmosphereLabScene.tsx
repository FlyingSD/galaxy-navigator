// ---------------------------------------------------------------------------
// AtmosphereLabScene — R3F scene root for the atmospheric simulation
// ---------------------------------------------------------------------------

import { OrbitControls } from '@react-three/drei'
import { AtmosphereColumn } from './AtmosphereColumn'
import { LabClouds } from './LabClouds'
import { PrecipitationParticles } from './PrecipitationParticles'
import { ConvectionParticles } from './ConvectionParticles'
import { AltitudeMarkers } from './AltitudeMarkers'
import { LabSky } from './LabSky'

export function AtmosphereLabScene() {
  return (
    <>
      <LabSky />
      <ambientLight intensity={0.4} />
      <directionalLight position={[8, 15, 5]} intensity={1.2} />

      <OrbitControls
        target={[0, 6, 0]}
        minDistance={8}
        maxDistance={35}
        minPolarAngle={0.3}
        maxPolarAngle={Math.PI * 0.55}
        enablePan={false}
      />

      <AtmosphereColumn />
      <LabClouds />
      <PrecipitationParticles />
      <ConvectionParticles />
      <AltitudeMarkers />
    </>
  )
}
