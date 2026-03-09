import { describe, it, expect, beforeEach } from 'vitest';
import * as THREE from 'three';
import { useAppStore } from './useAppStore';
import type { PlanetData } from '../data/planets';

const mockPlanet: PlanetData = {
  name: 'TestPlanet',
  nameBg: 'Тест',
  texture: '/textures/test.jpg',
  textures: { low: '/textures/test_256.jpg', high: '/textures/test_1k.jpg' },
  radius: 1,
  distance: 10,
  orbitSpeed: 0.001,
  rotationSpeed: 0.01,
  tilt: 0,
  info: {
    type: 'Test',
    diameter: '1 km',
    distanceFromSun: '1 AU',
    dayLength: '1 day',
    yearLength: '1 year',
    moons: 0,
    temperature: '0°C',
    facts: ['Test fact'],
  },
};

describe('useAppStore', () => {
  beforeEach(() => {
    useAppStore.setState({
      selectedPlanet: null,
      cameraTarget: null,
      zoomLevel: 2,
      webglLost: false,
    });
  });

  it('has correct initial state', () => {
    const state = useAppStore.getState();
    expect(state.selectedPlanet).toBeNull();
    expect(state.cameraTarget).toBeNull();
    expect(state.zoomLevel).toBe(2);
    expect(state.webglLost).toBe(false);
  });

  it('selectPlanet sets planet and clears on null', () => {
    useAppStore.getState().selectPlanet(mockPlanet);
    expect(useAppStore.getState().selectedPlanet).toBe(mockPlanet);

    useAppStore.getState().selectPlanet(null);
    expect(useAppStore.getState().selectedPlanet).toBeNull();
    expect(useAppStore.getState().cameraTarget).toBeNull();
  });

  it('setCameraTarget and clearCameraTarget', () => {
    const pos = new THREE.Vector3(1, 2, 3);
    useAppStore.getState().setCameraTarget(pos, 5);

    const target = useAppStore.getState().cameraTarget;
    expect(target).not.toBeNull();
    expect(target!.position.x).toBe(1);
    expect(target!.position.y).toBe(2);
    expect(target!.position.z).toBe(3);
    expect(target!.radius).toBe(5);

    useAppStore.getState().clearCameraTarget();
    expect(useAppStore.getState().cameraTarget).toBeNull();
  });

  it('zoomLevel transitions (numeric)', () => {
    useAppStore.getState().setZoomLevel(3);
    expect(useAppStore.getState().zoomLevel).toBe(3);

    useAppStore.getState().setZoomLevel(4);
    expect(useAppStore.getState().zoomLevel).toBe(4);

    useAppStore.getState().setZoomLevel(2);
    expect(useAppStore.getState().zoomLevel).toBe(2);
  });

  it('webglLost flag', () => {
    useAppStore.getState().setWebGLLost(true);
    expect(useAppStore.getState().webglLost).toBe(true);

    useAppStore.getState().setWebGLLost(false);
    expect(useAppStore.getState().webglLost).toBe(false);
  });
});
