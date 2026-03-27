import type { ArcConfig, DepthColor } from './types';

export const ARC_DEFAULTS: ArcConfig = {
  baseRadius: 200,
  shrinkFactor: 0.65,
  angularGap: 0.25,
  maxAngle: Math.PI * 0.28,
  friction: 0.85,
  snapK: 0.15,
  wheelSens: 0.0012,
};

// Neon palette matching project design tokens (glass.css)
export const DEPTH_COLORS: DepthColor[] = [
  { accent: '#3edae0', ring: 'rgba(62,218,224,0.15)', text: '#e0f7fa', dim: '#3edae030' },  // cyan — root
  { accent: '#4ade80', ring: 'rgba(74,222,128,0.15)', text: '#ecfdf5', dim: '#4ade8030' },    // green — L1
  { accent: '#e8a840', ring: 'rgba(232,168,64,0.15)', text: '#fff8e1', dim: '#e8a84030' },   // amber — L2
  { accent: '#e06055', ring: 'rgba(224,96,85,0.15)', text: '#fce4ec', dim: '#e0605530' },     // redshift — L3
];

export const col = (depth: number): DepthColor =>
  DEPTH_COLORS[Math.min(depth, DEPTH_COLORS.length - 1)];
