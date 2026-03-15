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
  semiMajorAxisAU: 1.0,
  eccentricity: 0.017,
  inclinationDeg: 0,
  longitudeAscNodeDeg: 0,
  argPerihelionDeg: 0,
  meanAnomalyDeg: 0,
  orbitalPeriodDays: 365.25,
  rotationPeriodHours: 24,
  radiusKm: 6371,
  tilt: 0,
  moons: [],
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
      flyTarget: null,
      showOctree: true,
      webglLost: false,
    });
  });

  it('has correct initial state', () => {
    const state = useAppStore.getState();
    expect(state.selectedPlanet).toBeNull();
    expect(state.cameraTarget).toBeNull();
    expect(state.flyTarget).toBeNull();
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

  it('flyTarget defaults to null and setFlyTarget works', () => {
    expect(useAppStore.getState().flyTarget).toBeNull();

    const target = {
      position: new THREE.Vector3(10, 20, 30),
      label: 'Alpha Centauri',
    };
    useAppStore.getState().setFlyTarget(target);
    expect(useAppStore.getState().flyTarget).toEqual(target);

    useAppStore.getState().setFlyTarget(null);
    expect(useAppStore.getState().flyTarget).toBeNull();
  });

  it('webglLost flag', () => {
    useAppStore.getState().setWebGLLost(true);
    expect(useAppStore.getState().webglLost).toBe(true);

    useAppStore.getState().setWebGLLost(false);
    expect(useAppStore.getState().webglLost).toBe(false);
  });

  it('toggleOctree', () => {
    expect(useAppStore.getState().showOctree).toBe(true);
    useAppStore.getState().toggleOctree();
    expect(useAppStore.getState().showOctree).toBe(false);
    useAppStore.getState().toggleOctree();
    expect(useAppStore.getState().showOctree).toBe(true);
  });
});
