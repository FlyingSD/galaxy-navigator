// SVG icon components for stat cells (PRD §4C) — extracted from StellarCodex.tsx for future use

import type { JSX } from 'react';

export const STAT_ICONS: Record<string, JSX.Element> = {
  'Диаметър': <svg width="10" height="10" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="none" stroke="currentColor" strokeWidth="1" /></svg>,
  'Разстояние': <svg width="14" height="10" viewBox="0 0 14 10"><line x1="1" y1="5" x2="13" y2="5" stroke="currentColor" strokeWidth="1" /><circle cx="1" cy="5" r="1.5" fill="currentColor" /><circle cx="13" cy="5" r="1.5" fill="currentColor" /></svg>,
  'Ден': <svg width="10" height="10" viewBox="0 0 10 10"><path d="M5 1 A4 4 0 1 1 4.99 1" fill="none" stroke="currentColor" strokeWidth="1" /><path d="M5 1 L6.5 2.5" stroke="currentColor" strokeWidth="1" fill="none" /></svg>,
  'Година': <svg width="12" height="10" viewBox="0 0 12 10"><ellipse cx="6" cy="5" rx="5" ry="3" fill="none" stroke="currentColor" strokeWidth="1" /></svg>,
  'Спътници': <svg width="10" height="10" viewBox="0 0 10 10"><circle cx="5" cy="5" r="3" fill="currentColor" /></svg>,
  'Температура': <svg width="8" height="12" viewBox="0 0 8 12"><rect x="3" y="1" width="2" height="7" rx="1" fill="none" stroke="currentColor" strokeWidth="0.8" /><circle cx="4" cy="9.5" r="2" fill="none" stroke="currentColor" strokeWidth="0.8" /></svg>,
};

// Color accents for extreme stat values (PRD §4C) — hardcoded thresholds
export function getStatAccent(label: string, value: string): string | undefined {
  const numStr = value.replace(/[^0-9.-]/g, '');
  const num = parseFloat(numStr);
  if (isNaN(num)) return undefined;
  if (label === 'Температура' && num > 400) return 'rgba(232, 168, 64, 0.7)';
  if (label === 'Спътници' && num >= 80) return 'rgba(62, 218, 224, 0.7)';
  if (label === 'Диаметър' && num > 100000) return 'rgba(74, 222, 128, 0.7)';
  return undefined;
}
