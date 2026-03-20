// ---------------------------------------------------------------------------
// Major world cities layer — point sprites on globe surface + labels at zoom
// ---------------------------------------------------------------------------

import { useEffect, useMemo } from 'react'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import type { CityData } from '../data/earthTypes'
import { useEarthStore } from '../stores/useEarthStore'

const DEG2RAD = Math.PI / 180

// 20 major world cities with Bulgarian names
const CITIES: CityData[] = [
  { name: 'София', lat: 42.6977, lng: 23.3219, population: 1_307_439, countryCode: 'BG' },
  { name: 'Лондон', lat: 51.5074, lng: -0.1278, population: 8_982_000, countryCode: 'GB' },
  { name: 'Париж', lat: 48.8566, lng: 2.3522, population: 2_161_000, countryCode: 'FR' },
  { name: 'Берлин', lat: 52.52, lng: 13.405, population: 3_748_148, countryCode: 'DE' },
  { name: 'Москва', lat: 55.7558, lng: 37.6173, population: 12_506_468, countryCode: 'RU' },
  { name: 'Токио', lat: 35.6762, lng: 139.6503, population: 13_960_000, countryCode: 'JP' },
  { name: 'Пекин', lat: 39.9042, lng: 116.4074, population: 21_540_000, countryCode: 'CN' },
  { name: 'Ню Йорк', lat: 40.7128, lng: -74.006, population: 8_336_817, countryCode: 'US' },
  { name: 'Лос Анджелис', lat: 34.0522, lng: -118.2437, population: 3_979_576, countryCode: 'US' },
  { name: 'Сидни', lat: -33.8688, lng: 151.2093, population: 5_312_163, countryCode: 'AU' },
  { name: 'Кайро', lat: 30.0444, lng: 31.2357, population: 9_540_000, countryCode: 'EG' },
  { name: 'Рио де Жанейро', lat: -22.9068, lng: -43.1729, population: 6_748_000, countryCode: 'BR' },
  { name: 'Мумбай', lat: 19.076, lng: 72.8777, population: 12_478_447, countryCode: 'IN' },
  { name: 'Истанбул', lat: 41.0082, lng: 28.9784, population: 15_462_452, countryCode: 'TR' },
  { name: 'Дубай', lat: 25.2048, lng: 55.2708, population: 3_331_420, countryCode: 'AE' },
  { name: 'Сингапур', lat: 1.3521, lng: 103.8198, population: 5_685_807, countryCode: 'SG' },
  { name: 'Торонто', lat: 43.6532, lng: -79.3832, population: 2_794_356, countryCode: 'CA' },
  { name: 'Мексико Сити', lat: 19.4326, lng: -99.1332, population: 9_209_944, countryCode: 'MX' },
  { name: 'Буенос Айрес', lat: -34.6037, lng: -58.3816, population: 3_075_646, countryCode: 'AR' },
  { name: 'Найроби', lat: -1.2921, lng: 36.8219, population: 4_397_073, countryCode: 'KE' },
]

interface GlobeCityLayerProps {
  globeRadius?: number
}

/**
 * Convert lat/lng to 3D position on globe surface.
 */
function geoToPosition(
  lat: number,
  lng: number,
  radius: number,
): [number, number, number] {
  const phi = (90 - lat) * DEG2RAD
  const theta = (lng + 180) * DEG2RAD
  const x = -radius * Math.sin(phi) * Math.cos(theta)
  const y = radius * Math.cos(phi)
  const z = radius * Math.sin(phi) * Math.sin(theta)
  return [x, y, z]
}

export function GlobeCityLayer({ globeRadius = 1 }: GlobeCityLayerProps) {
  const showCities = useEarthStore((s) => s.showCities)
  const globeZoom = useEarthStore((s) => s.globeZoom)
  // Slightly above surface to avoid z-fighting
  const surfaceRadius = globeRadius * 1.002

  // Pre-compute positions and build geometry
  const { geometry, positions3D } = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    const posArray = new Float32Array(CITIES.length * 3)
    const computed: Array<[number, number, number]> = []

    for (let i = 0; i < CITIES.length; i++) {
      const city = CITIES[i]
      const [x, y, z] = geoToPosition(city.lat, city.lng, surfaceRadius)
      posArray[i * 3] = x
      posArray[i * 3 + 1] = y
      posArray[i * 3 + 2] = z
      computed.push([x, y, z])
    }

    geo.setAttribute('position', new THREE.BufferAttribute(posArray, 3))
    return { geometry: geo, positions3D: computed }
  }, [surfaceRadius])

  const material = useMemo(
    () =>
      new THREE.PointsMaterial({
        color: 0xffaa44,
        size: 1.2,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  )

  // Dispose GPU resources on unmount
  useEffect(() => () => { geometry.dispose() }, [geometry])
  useEffect(() => () => { material.dispose() }, [material])

  if (!showCities) return null

  // Show labels only at continent zoom or closer
  const showLabels =
    globeZoom === 'continent' ||
    globeZoom === 'country' ||
    globeZoom === 'terrain'

  return (
    <group>
      <points geometry={geometry} material={material} />
      {showLabels &&
        CITIES.map((city, i) => (
          <Html
            key={city.name}
            center
            distanceFactor={300}
            position={positions3D[i]}
            style={{
              color: '#ffaa44',
              fontSize: '9px',
              fontWeight: 600,
              textShadow: '0 0 3px rgba(0,0,0,0.9)',
              pointerEvents: 'none',
              whiteSpace: 'nowrap',
              userSelect: 'none',
            }}
          >
            {city.name}
          </Html>
        ))}
    </group>
  )
}
