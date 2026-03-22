import * as THREE from 'three';

// Module-level map of current planet world positions, updated by Planet.tsx each frame.
// PlanetContextBar and other UI reads from here to navigate.
export const planetPositions = new Map<string, THREE.Vector3>();
