// ---------------------------------------------------------------------------
// AtmosphereColumn — vertical transparent column with temperature gradient
// ---------------------------------------------------------------------------

import { useMemo, useEffect } from 'react'
import * as THREE from 'three'
import { useAtmosphereLabStore } from '../../stores/useAtmosphereLabStore'

// Column dimensions (scene units: 1 unit = 1 km)
const WIDTH = 4
const HEIGHT = 15
const DEPTH = 4

const vertShader = /* glsl */ `
varying float vY;
void main() {
  vY = position.y / ${HEIGHT.toFixed(1)};
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const fragShader = /* glsl */ `
uniform vec3 uBottomColor;
uniform vec3 uTopColor;
uniform float uOpacity;
varying float vY;

void main() {
  vec3 color = mix(uBottomColor, uTopColor, vY);
  gl_FragColor = vec4(color, uOpacity * (0.08 + vY * 0.04));
}
`

/** Map temperature to color: cold=blue, mild=green, hot=red */
function tempToColor(tempC: number): THREE.Color {
  if (tempC < -10) return new THREE.Color(0.1, 0.2, 0.8)
  if (tempC < 10) return new THREE.Color(0.1, 0.5, 0.7)
  if (tempC < 25) return new THREE.Color(0.2, 0.7, 0.3)
  if (tempC < 35) return new THREE.Color(0.9, 0.7, 0.1)
  return new THREE.Color(0.9, 0.2, 0.05)
}

/** Ground color by temperature */
function groundColor(tempC: number): string {
  if (tempC < -10) return '#e0e8ff' // snow
  if (tempC < 5) return '#8b9a6b' // cold grass
  if (tempC < 25) return '#5a8a3c' // green
  if (tempC < 35) return '#c4a43e' // dry
  return '#d4a054' // desert
}

export function AtmosphereColumn() {
  const temperature = useAtmosphereLabStore((s) => s.input.temperature)
  const output = useAtmosphereLabStore((s) => s.output)

  const bottomColor = useMemo(() => tempToColor(temperature + output.greenhouseWarming), [temperature, output.greenhouseWarming])
  const topColor = useMemo(() => new THREE.Color(0.05, 0.1, 0.4), [])

  const geometry = useMemo(() => {
    const geo = new THREE.BoxGeometry(WIDTH, HEIGHT, DEPTH)
    geo.translate(0, HEIGHT / 2, 0)
    return geo
  }, [])

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: vertShader,
        fragmentShader: fragShader,
        uniforms: {
          uBottomColor: { value: bottomColor },
          uTopColor: { value: topColor },
          uOpacity: { value: 1 },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [bottomColor, topColor],
  )

  // Update uniform when color changes
  useEffect(() => {
    material.uniforms.uBottomColor.value = bottomColor
  }, [bottomColor, material])

  useEffect(() => () => {
    geometry.dispose()
    material.dispose()
  }, [geometry, material])

  const gColor = groundColor(temperature + output.greenhouseWarming)

  return (
    <group>
      {/* Atmosphere column */}
      <mesh geometry={geometry} material={material} />

      {/* Wireframe edges for structure */}
      <mesh position={[0, HEIGHT / 2, 0]}>
        <boxGeometry args={[WIDTH, HEIGHT, DEPTH]} />
        <meshBasicMaterial wireframe color="#ffffff" transparent opacity={0.04} />
      </mesh>

      {/* Ground plane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
        <planeGeometry args={[WIDTH * 2, DEPTH * 2]} />
        <meshStandardMaterial color={gColor} roughness={0.9} />
      </mesh>

      {/* Tropopause line */}
      <mesh position={[0, Math.min(output.tropopause, HEIGHT), 0]}>
        <boxGeometry args={[WIDTH + 0.5, 0.02, DEPTH + 0.5]} />
        <meshBasicMaterial color="#ffcc00" transparent opacity={0.3} />
      </mesh>
    </group>
  )
}
