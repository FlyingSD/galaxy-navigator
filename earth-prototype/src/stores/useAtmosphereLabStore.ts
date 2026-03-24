// ---------------------------------------------------------------------------
// Atmosphere Lab Store — Zustand state for the lab simulation
// ---------------------------------------------------------------------------

import { create } from 'zustand'
import { computeAtmosphere, type AtmosphereInput, type AtmosphereOutput } from '../core/atmosphereModel'
import type { AtmospherePreset } from '../data/atmospherePresets'

const DEFAULT_INPUT: AtmosphereInput = {
  temperature: 20,
  humidity: 55,
  pressure: 1013,
  altitude: 0,
  co2: 420,
}

interface AtmosphereLabState {
  labOpen: boolean

  // Inputs (slider values)
  input: AtmosphereInput

  // Computed output (recalculated on every input change)
  output: AtmosphereOutput

  // Source location (if loaded from globe)
  sourceName: string | null

  // Actions
  openLab: () => void
  closeLab: () => void
  setInput: <K extends keyof AtmosphereInput>(field: K, value: AtmosphereInput[K]) => void
  applyPreset: (preset: AtmospherePreset) => void
}

export const useAtmosphereLabStore = create<AtmosphereLabState>((set) => ({
  labOpen: false,
  input: DEFAULT_INPUT,
  output: computeAtmosphere(DEFAULT_INPUT),
  sourceName: null,

  openLab: () => set({ labOpen: true }),
  closeLab: () => set({ labOpen: false }),

  setInput: (field, value) =>
    set((state) => {
      const next = { ...state.input, [field]: value }
      return { input: next, output: computeAtmosphere(next) }
    }),

  applyPreset: (preset) => {
    const input: AtmosphereInput = {
      temperature: preset.temperature,
      humidity: preset.humidity,
      pressure: preset.pressure,
      altitude: preset.altitude,
      co2: preset.co2,
    }
    set({ input, output: computeAtmosphere(input), sourceName: preset.name })
  },
}))
