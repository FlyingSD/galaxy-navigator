// ---------------------------------------------------------------------------
// Atmosphere Lab presets — real-world starting conditions
// ---------------------------------------------------------------------------

import type { AtmosphereInput } from '../core/atmosphereModel'

export interface AtmospherePreset extends AtmosphereInput {
  name: string
  icon: string
  desc: string
}

export const PRESETS: AtmospherePreset[] = [
  { name: 'София', icon: '🇧🇬', desc: 'Умерен континентален', temperature: 20, humidity: 55, pressure: 1015, altitude: 550, co2: 420 },
  { name: 'Сахара', icon: '🏜️', desc: 'Горещ пустинен', temperature: 45, humidity: 8, pressure: 1010, altitude: 400, co2: 420 },
  { name: 'Амазония', icon: '🌴', desc: 'Тропическа влага', temperature: 32, humidity: 92, pressure: 1008, altitude: 80, co2: 420 },
  { name: 'Антарктида', icon: '🧊', desc: 'Полярен студ', temperature: -35, humidity: 55, pressure: 980, altitude: 2800, co2: 420 },
  { name: 'Хималаи', icon: '🏔️', desc: 'Високопланинско', temperature: -8, humidity: 40, pressure: 540, altitude: 5400, co2: 420 },
  { name: 'Торнадо алея', icon: '🌪️', desc: 'Екстремна нестабилност', temperature: 35, humidity: 85, pressure: 990, altitude: 300, co2: 420 },
  { name: 'Океан', icon: '🌊', desc: 'Морски умерен', temperature: 22, humidity: 78, pressure: 1013, altitude: 0, co2: 420 },
  { name: '1750 г.', icon: '🏭', desc: 'Прединдустриално', temperature: 18, humidity: 55, pressure: 1013, altitude: 0, co2: 280 },
]
