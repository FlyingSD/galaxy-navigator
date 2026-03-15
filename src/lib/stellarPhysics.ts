// Derive stellar physical properties from observable data (B-V color index, magnitude).
// Uses well-known empirical relations from astrophysics.

/** Ballesteros (2012) formula: B-V color index → effective temperature (Kelvin) */
export function bvToTemperature(bv: number): number {
  // Clamp to valid range
  const clamped = Math.max(-0.4, Math.min(bv, 2.0));
  return Math.round(4600 * (1 / (0.92 * clamped + 1.7) + 1 / (0.92 * clamped + 0.62)));
}

/** Temperature → spectral type with subclass (e.g., "G2V", "K5V") */
export function temperatureToSpectralFull(temp: number): string {
  // Spectral class boundaries and subclass interpolation
  const classes: [string, number, number][] = [
    ['O', 30000, 60000],
    ['B', 10000, 30000],
    ['A', 7500, 10000],
    ['F', 6000, 7500],
    ['G', 5200, 6000],
    ['K', 3700, 5200],
    ['M', 2400, 3700],
  ];

  for (const [letter, low, high] of classes) {
    if (temp >= low) {
      // Subclass 0-9: 0 = hottest within class, 9 = coolest
      const frac = 1 - (temp - low) / (high - low);
      const sub = Math.max(0, Math.min(9, Math.round(frac * 9)));
      return `${letter}${sub}V`;
    }
  }
  return 'M9V';
}

/**
 * Estimate stellar radius (solar radii) from apparent magnitude,
 * distance (parsecs), and temperature (K).
 * Uses: absolute mag → luminosity → Stefan-Boltzmann → radius.
 */
export function estimateRadius(apparentMag: number, distancePc: number, tempK: number): number {
  if (distancePc <= 0 || tempK <= 0) return 1.0;

  // Absolute magnitude: M = m - 5*log10(d/10)
  const absMag = apparentMag - 5 * Math.log10(distancePc / 10);

  // Luminosity in solar luminosities: L = 10^((M_sun - M) / 2.5)
  const M_SUN = 4.83;
  const luminosity = Math.pow(10, (M_SUN - absMag) / 2.5);

  // Stefan-Boltzmann: R = sqrt(L) * (T_sun / T)^2
  const T_SUN = 5778;
  const radius = Math.sqrt(luminosity) * Math.pow(T_SUN / tempK, 2);

  // Clamp to reasonable range (0.01 = white dwarf, 1500 = supergiant)
  return Math.max(0.01, Math.min(radius, 1500));
}

/**
 * Estimate stellar mass (solar masses) from temperature.
 * Rough main-sequence mass-temperature relation.
 */
export function estimateMass(tempK: number): number {
  if (tempK >= 30000) return 16 + (tempK - 30000) / 5000; // O stars
  if (tempK >= 10000) return 2.1 + ((tempK - 10000) / 20000) * 14; // B stars
  if (tempK >= 7500) return 1.4 + ((tempK - 7500) / 2500) * 0.7; // A stars
  if (tempK >= 6000) return 1.04 + ((tempK - 6000) / 1500) * 0.36; // F stars
  if (tempK >= 5200) return 0.8 + ((tempK - 5200) / 800) * 0.24; // G stars
  if (tempK >= 3700) return 0.45 + ((tempK - 3700) / 1500) * 0.35; // K stars
  return Math.max(0.08, 0.08 + ((tempK - 2400) / 1300) * 0.37); // M stars
}

/** Stellar classification description in Bulgarian */
export function spectralDescription(spectralType: string): string {
  const letter = spectralType.charAt(0);
  switch (letter) {
    case 'O':
      return 'Синя свръхгореща звезда';
    case 'B':
      return 'Синьо-бяла гореща звезда';
    case 'A':
      return 'Бяла звезда';
    case 'F':
      return 'Жълто-бяла звезда';
    case 'G':
      return 'Жълта звезда (като Слънцето)';
    case 'K':
      return 'Оранжева звезда';
    case 'M':
      return 'Червено джудже';
    default:
      return 'Звезда';
  }
}
