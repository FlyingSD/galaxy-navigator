import type * as THREE from 'three';

let _worldGroup: THREE.Group | null = null;

export function setWorldGroupRef(group: THREE.Group | null): void {
  _worldGroup = group;
}

export function getWorldGroupRef(): THREE.Group | null {
  return _worldGroup;
}
