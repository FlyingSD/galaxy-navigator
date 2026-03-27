import type { ArcConfig, DepthColor } from './types';

export const ARC_DEFAULTS: ArcConfig = {
  baseRadius: 260,
  shrinkFactor: 0.65,
  angularGap: 0.22,
  maxAngle: Math.PI * 0.3,
  friction: 0.88,
  snapK: 0.12,
  wheelSens: 0.005,
};

export const DEPTH_COLORS: DepthColor[] = [
  { accent: '#00e5ff', ring: 'rgba(0,229,255,0.15)', text: '#e0f7fa', dim: '#00e5ff30' },
  { accent: '#ce93d8', ring: 'rgba(206,147,216,0.15)', text: '#f3e5f5', dim: '#ce93d830' },
  { accent: '#ffd740', ring: 'rgba(255,215,64,0.15)', text: '#fff8e1', dim: '#ffd74030' },
  { accent: '#ff80ab', ring: 'rgba(255,128,171,0.15)', text: '#fce4ec', dim: '#ff80ab30' },
];

export const col = (depth: number): DepthColor =>
  DEPTH_COLORS[Math.min(depth, DEPTH_COLORS.length - 1)];
