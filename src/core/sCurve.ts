export function sCurve(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped * clamped * (3 - 2 * clamped);
}

export function flightDuration(distance: number): number {
  const raw = Math.log10(distance + 1) * 1.5;
  return Math.max(0.8, Math.min(4.0, raw));
}
