import type * as THREE from 'three';

export type CameraState = 'idle' | 'aligning' | 'pausing' | 'flying' | 'orbiting' | 'viewing';

export interface FlyTarget {
  position: THREE.Vector3;
  lookAt?: THREE.Vector3; // where camera looks (defaults to position)
  label: string;
  constellationAbbr?: string; // triggers detail view on arrival
  systemId?: string; // triggers mid-flight canvas swap to star system
  galaxyPosition?: [number, number, number]; // star's position in galaxy coords (for star-detail placement)
  isApproach?: boolean; // arrival phase: particles decelerate (many→few), skip alignment
  spacecraftId?: string; // triggers spacecraft detail view on arrival
}

export type CanvasScene =
  | { type: 'galaxy' }
  | { type: 'star-detail'; systemId: string; galaxyPosition: [number, number, number] }
  | { type: 'constellation-detail'; abbr: string }
  | { type: 'spacecraft-detail'; spacecraftId: string };

export interface POI {
  id: string;
  position: [number, number, number];
  type: 'star' | 'constellation' | 'planet' | 'sun' | 'nebula';
  label: string;
  labelBg: string;
  magnitude?: number;
  gridLevel?: number;
}
