import type * as THREE from 'three';

export type CameraState = 'idle' | 'flying' | 'orbiting';

export interface FlyTarget {
  position: THREE.Vector3;
  label: string;
}

export interface POI {
  id: string;
  position: [number, number, number];
  type: 'star' | 'constellation' | 'planet' | 'sun' | 'nebula';
  label: string;
  labelBg: string;
  magnitude?: number;
}
