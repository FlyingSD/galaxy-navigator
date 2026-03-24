// ---------------------------------------------------------------------------
// Atmosphere Model — pure physics, zero React
// ---------------------------------------------------------------------------
// Deterministic formulas for atmospheric simulation.
// Input: surface conditions (T, humidity, pressure, altitude, CO2)
// Output: derived values (dew point, cloud height, storm energy, etc.)
// ---------------------------------------------------------------------------

// --- Constants ---
const GRAVITY = 9.80665 // m/s²
const DRY_LAPSE_RATE = 9.8 // °C per km
const MOIST_LAPSE_RATE = 5.0 // °C per km (approximate)

// Magnus formula constants
const MAGNUS_A = 17.27
const MAGNUS_B = 237.7 // °C

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface AtmosphereInput {
  temperature: number // °C, surface
  humidity: number // %, 0-100
  pressure: number // hPa, surface
  altitude: number // m, observation altitude
  co2: number // ppm
}

export interface AtmosphereOutput {
  dewPoint: number // °C
  lcl: number // m AGL (cloud base altitude)
  cape: number // J/kg (storm energy)
  lapseRate: number // °C/km (blended dry/moist)
  precipRate: number // mm/h
  precipType: 'none' | 'rain' | 'snow' | 'hail'
  windSpeed: number // m/s
  cloudType: 'none' | 'cumulus' | 'stratus' | 'cumulonimbus'
  cloudCoverage: number // 0-1
  stabilityClass: 'stable' | 'neutral' | 'unstable' | 'extreme'
  temperatureAtAltitude: number // °C at observation altitude
  convectionStrength: number // 0-1 normalized
  greenhouseWarming: number // °C added by CO2 above 280 ppm
  tropopause: number // km
}

// ---------------------------------------------------------------------------
// Core formulas
// ---------------------------------------------------------------------------

/** Dew point from temperature and relative humidity (Magnus formula) */
export function calcDewPoint(tempC: number, humidityPct: number): number {
  if (humidityPct <= 0) return -50
  const rh = Math.max(1, Math.min(100, humidityPct))
  const alpha = (MAGNUS_A * tempC) / (MAGNUS_B + tempC) + Math.log(rh / 100)
  return (MAGNUS_B * alpha) / (MAGNUS_A - alpha)
}

/** Lifting Condensation Level — altitude where clouds form (Espy's estimate) */
export function calcLCL(tempC: number, dewPointC: number): number {
  return Math.max(0, 125 * (tempC - dewPointC))
}

/** Blended lapse rate based on humidity */
export function calcLapseRate(humidityPct: number): number {
  const t = Math.min(1, Math.max(0, humidityPct / 100))
  return DRY_LAPSE_RATE - (DRY_LAPSE_RATE - MOIST_LAPSE_RATE) * t
}

/** Temperature at a given altitude */
export function calcTempAtAltitude(surfaceTempC: number, lapseRate: number, altitudeM: number): number {
  return surfaceTempC - lapseRate * (altitudeM / 1000)
}

/** Simplified CAPE (Convective Available Potential Energy) */
export function calcCAPE(tempC: number, humidityPct: number, lclM: number): number {
  // Higher when: hot surface + humid + low LCL
  const buoyancy = Math.max(0, tempC - 15) * (humidityPct / 100)
  const depth = Math.max(0, 12000 - lclM) / 1000 // km of convective depth
  return buoyancy * depth * GRAVITY * 3
}

/** Precipitation rate and type */
export function calcPrecipitation(
  cape: number,
  humidityPct: number,
  tempC: number,
): { rate: number; type: 'none' | 'rain' | 'snow' | 'hail' } {
  // No precip below 60% humidity
  if (humidityPct < 60) return { rate: 0, type: 'none' }

  const humidityFactor = Math.max(0, (humidityPct - 60) / 40) // 0-1 from 60-100%
  const rate = humidityFactor * Math.sqrt(Math.max(0, cape)) * 0.08

  if (rate < 0.1) return { rate: 0, type: 'none' }

  // Type based on temperature
  if (tempC < -5) return { rate, type: 'snow' }
  if (cape > 2000 && tempC < 5) return { rate: rate * 1.5, type: 'hail' }
  return { rate, type: 'rain' }
}

/** Wind speed from pressure deviation */
export function calcWindSpeed(pressureHPa: number): number {
  return Math.abs(pressureHPa - 1013.25) * 0.25
}

/** Cloud type and coverage */
export function calcClouds(
  lclM: number,
  cape: number,
  humidityPct: number,
): { type: 'none' | 'cumulus' | 'stratus' | 'cumulonimbus'; coverage: number } {
  if (humidityPct < 40) return { type: 'none', coverage: 0 }

  const coverage = Math.min(1, (humidityPct - 40) / 50) // 0-1 from 40-90%

  if (cape > 1500 && humidityPct > 70) {
    return { type: 'cumulonimbus', coverage: Math.min(1, coverage * 1.3) }
  }
  if (lclM < 2000) {
    return { type: 'stratus', coverage }
  }
  return { type: 'cumulus', coverage: coverage * 0.8 }
}

/** Stability class */
export function calcStability(cape: number): 'stable' | 'neutral' | 'unstable' | 'extreme' {
  if (cape < 300) return 'stable'
  if (cape < 1000) return 'neutral'
  if (cape < 2500) return 'unstable'
  return 'extreme'
}

/** Greenhouse warming from CO2 (logarithmic forcing) */
export function calcGreenhouseWarming(co2ppm: number): number {
  if (co2ppm <= 280) return 0
  // Simplified: ~3°C per doubling of CO2 (climate sensitivity)
  return 3 * Math.log2(co2ppm / 280)
}

/** Tropopause height — varies with surface temperature */
export function calcTropopause(surfaceTempC: number): number {
  // Tropics (~30°C) → ~17km, Poles (~-30°C) → ~8km
  return 10 + surfaceTempC * 0.12
}

/** Convection strength (0-1 normalized) */
export function calcConvectionStrength(tempC: number, humidityPct: number): number {
  // Convection starts above ~20°C and increases with humidity
  const tempFactor = Math.max(0, (tempC - 15) / 30) // 0-1 from 15-45°C
  const humFactor = humidityPct / 100
  return Math.min(1, tempFactor * (0.5 + humFactor * 0.5))
}

// ---------------------------------------------------------------------------
// Main compute function
// ---------------------------------------------------------------------------

export function computeAtmosphere(input: AtmosphereInput): AtmosphereOutput {
  const { temperature, humidity, pressure, altitude, co2 } = input

  // Add greenhouse warming to base temperature
  const ghWarming = calcGreenhouseWarming(co2)
  const effectiveTemp = temperature + ghWarming

  const dewPoint = calcDewPoint(effectiveTemp, humidity)
  const lcl = calcLCL(effectiveTemp, dewPoint)
  const lapseRate = calcLapseRate(humidity)
  const cape = calcCAPE(effectiveTemp, humidity, lcl)
  const { rate: precipRate, type: precipType } = calcPrecipitation(cape, humidity, effectiveTemp)
  const windSpeed = calcWindSpeed(pressure)
  const { type: cloudType, coverage: cloudCoverage } = calcClouds(lcl, cape, humidity)
  const stabilityClass = calcStability(cape)
  const temperatureAtAltitude = calcTempAtAltitude(effectiveTemp, lapseRate, altitude)
  const convectionStrength = calcConvectionStrength(effectiveTemp, humidity)
  const tropopause = calcTropopause(effectiveTemp)

  return {
    dewPoint,
    lcl,
    cape,
    lapseRate,
    precipRate,
    precipType,
    windSpeed,
    cloudType,
    cloudCoverage,
    stabilityClass,
    temperatureAtAltitude,
    convectionStrength,
    greenhouseWarming: ghWarming,
    tropopause,
  }
}
