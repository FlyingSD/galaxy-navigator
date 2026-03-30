import { useRef, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useAppStore } from '../stores/useAppStore';
import { useMinimapStore, isPointerOverGlobe } from '../stores/useMinimapStore';
import { worldOffset, cameraQuat, dragState, flightState } from '../core/floatingOrigin';
import { consumePendingRestore } from '../core/saveState';
import { startAmbientMusic } from '../core/ambientMusic';
import type { CameraState } from '../core/types';
import {
  localDistance,
  handleFlightInit,
  handleAligning,
  handlePausing,
  handleFlying,
  handleFollow,
  handleWASD,
  handleRoll,
  type CameraRefs,
} from '../core/cameraPhases';

// Scratch vectors for input handlers only
const _euler = new THREE.Euler();
const _forward = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();

// ── Intro fly-in + orbit constants ──
/** Fly-in duration in seconds */
const INTRO_FLY_DURATION = 3.5;
/** Radians per second for orbit after fly-in (~3 min full orbit) */
const INTRO_ORBIT_SPEED = 0.035;
/** Camera height during orbit phase */
const INTRO_Y = 8;

// Cubic Bezier control points: diagonal dive + sweep
const _introP0 = new THREE.Vector3(100, 80, 200);  // start: high, diagonal (~240 units)
const _introP1 = new THREE.Vector3(40, 35, 100);   // dive phase
const _introP2 = new THREE.Vector3(-20, 12, 65);   // sweep left
const _introP3 = new THREE.Vector3(0, 8, 50);      // settle at final angle

// Scratch vectors for intro (zero allocations in useFrame)
const _introPos = new THREE.Vector3();
const _introLookDir = new THREE.Vector3();
let _introTime = 0;

// ── Intro center (origin for "new", saved offset for "continue") ──
const _introCenter = new THREE.Vector3();

// Mouse rotation sensitivity
const ROTATE_SPEED = 0.003;

// ── Rotation inertia (module-level, zero allocations in useFrame) ──
const _rotVelocity = { x: 0, y: 0 };
/** Damping per reference frame (1/60s). Lower = stops faster. 0.85 ≈ 0.5s coast. */
const ROT_DAMPING = 0.85;
/** Reference frame time for frame-rate-independent damping */
const REF_DT = 1 / 60;
/** Below this threshold, snap velocity to zero to avoid micro-drift */
const ROT_EPSILON = 1e-5;

/** Called once on the first intro frame after appEntered — sets fly-in center */
function initIntroTarget(): void {
  const offset = consumePendingRestore();
  if (offset) {
    _introCenter.set(offset[0], offset[1], offset[2]);
  } else {
    _introCenter.set(0, 0, 0);
  }
}

export function CameraController() {
  const { camera } = useThree();

  // ── Shared refs (passed to all phase handlers) ──
  const refs: CameraRefs = {
    cameraState: useRef<CameraState>('intro'),
    isPointerDown: useRef(false),
    keysDown: useRef(new Set<string>()),
    flightProgress: useRef(0),
    flightDuration: useRef(2.0),
    flightStartPos: useRef(new THREE.Vector3()),
    flightEndPos: useRef(new THREE.Vector3()),
    flightStartQuat: useRef(new THREE.Quaternion()),
    flightEndQuat: useRef(new THREE.Quaternion()),
    alignProgress: useRef(0),
    alignStartQuat: useRef(new THREE.Quaternion()),
    alignEndQuat: useRef(new THREE.Quaternion()),
    pauseProgress: useRef(0),
    swapDone: useRef(false),
    followInitialized: useRef(false),
    followDistance: useRef(10),
    followTheta: useRef(0.8),
    followPhi: useRef(0.4),
    followBlend: useRef(0),
    followStartPos: useRef(new THREE.Vector3()),
    followStartQuat: useRef(new THREE.Quaternion()),
  };

  // Keep camera at origin and apply quaternion each frame
  useEffect(() => {
    camera.position.set(0, 0, 0);
    camera.quaternion.copy(cameraQuat);
  }, [camera]);

  // ── Input handlers ──
  useEffect(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return;

    /** Stop intro orbit on first user interaction + transition audio */
    const stopIntro = () => {
      if (refs.cameraState.current !== 'intro') return;
      refs.cameraState.current = 'idle';
      // Fade out landing music — user took control
      const audio = (window as unknown as Record<string, unknown>).__landingAudio as
        { fadeOut?: () => void } | undefined;
      if (audio?.fadeOut) audio.fadeOut();
      // Start ambient music (10s silence → fade-in)
      startAmbientMusic();
    };

    const onPointerDown = (e: PointerEvent) => {
      stopIntro();
      if (useAppStore.getState().activeScene.type === 'spacecraft-detail') return;
      if (useAppStore.getState().previewLock) return;
      if (useMinimapStore.getState().globeInteracting) return;
      if (isPointerOverGlobe(e.clientX, e.clientY)) return;
      if (e.button === 0 || e.button === 2) {
        refs.isPointerDown.current = true;
        dragState.distance = 0;
      }
    };

    const onContextMenu = (e: Event) => e.preventDefault();

    const onPointerMove = (e: PointerEvent) => {
      if (!refs.isPointerDown.current) return;
      if (useMinimapStore.getState().globeInteracting) return;

      const dx = e.clientX - (e.clientX - e.movementX);
      const dy = e.clientY - (e.clientY - e.movementY);

      dragState.distance += Math.abs(dx) + Math.abs(dy);

      if (refs.followInitialized.current) {
        refs.followTheta.current -= dx * ROTATE_SPEED;
        refs.followPhi.current = Math.max(
          0.1,
          Math.min(Math.PI - 0.1, refs.followPhi.current - dy * ROTATE_SPEED),
        );
      } else {
        // Store velocity for inertia — applied in useFrame
        _rotVelocity.x = dx * ROTATE_SPEED;
        _rotVelocity.y = dy * ROTATE_SPEED;
      }
    };

    const onPointerUp = () => {
      refs.isPointerDown.current = false;
      // _rotVelocity retains its last value → inertia coast in useFrame
    };

    const onWheel = (e: WheelEvent) => {
      stopIntro();
      if (useAppStore.getState().activeScene.type === 'spacecraft-detail') return;
      if (useAppStore.getState().previewLock) { e.preventDefault(); return; }
      if (isPointerOverGlobe(e.clientX, e.clientY)) return;
      e.preventDefault();

      const store = useAppStore.getState();
      if (store.cameraTarget && refs.followInitialized.current) {
        const zoomDelta = Math.sign(e.deltaY) * 0.15;
        const r = store.cameraTarget.radius;
        const minDist = Math.max(r * 2.5, 0.05);
        const maxDist = store.cameraTarget.radius * 20 + 50;
        refs.followDistance.current = Math.max(
          minDist,
          Math.min(maxDist, refs.followDistance.current * (1 + zoomDelta)),
        );
        return;
      }

      _forward.set(0, 0, -1).applyQuaternion(cameraQuat);

      const distLocal = localDistance();
      // Scroll speed: normal in solar system, only decreases after.
      // Never speeds up. Floor at 0.4 so distant stars are reachable but hard.
      // 0-24:   speed 1 (inner solar system)
      // 24-400: linear decrease 1 → 0.4 (leaving system, feels progressively harder)
      // 400+:   floor 0.4 (constant slow crawl through galaxy)
      const speedScale = distLocal < 24
        ? 1
        : Math.max(0.4, 1 - (distLocal - 24) * 0.0016);
      const raw = Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 150);
      // Touchpad: deltaMode=0 + small fractional deltas → dampen by 0.3×
      const isTouchpad = e.deltaMode === 0 && Math.abs(e.deltaY) < 80;
      let speed = raw * -0.05 * speedScale * (isTouchpad ? 0.3 : 1);

      const SOFT_LIMIT = 250_000;
      const HARD_LIMIT = 400_000;
      if (distLocal > SOFT_LIMIT) {
        const excess = (distLocal - SOFT_LIMIT) / 50_000;
        speed *= Math.exp(-excess * 3);
      }

      worldOffset.addScaledVector(_forward, speed);

      const newDist = worldOffset.length();
      if (newDist > HARD_LIMIT) {
        worldOffset.multiplyScalar(HARD_LIMIT / newDist);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      // Skip game controls when typing in input fields
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      stopIntro();
      refs.keysDown.current.add(e.code);

      if (e.code === 'Space') e.preventDefault();

      if (e.key === 'Escape') {
        const store = useAppStore.getState();
        let handled = false;

        // Minimap — close level by level (zone selection → globe)
        const mState = useMinimapStore.getState();
        if (mState.visible) {
          if (mState.drillPath.length > 1) {
            mState.drillOut();
          } else {
            mState.toggle();
          }
          handled = true;
        } else if (store.previewLock) {
          store.clearPreview();
          handled = true;
        } else if (
          refs.cameraState.current === 'flying' ||
          refs.cameraState.current === 'aligning' ||
          refs.cameraState.current === 'pausing'
        ) {
          refs.cameraState.current = 'idle';
          flightState.intensity = 0;
          flightState.active = false;
          flightState.progressOffset = 0;
          store.setFlyTarget(null);
          _rotVelocity.x = 0;
          _rotVelocity.y = 0;
          handled = true;
        } else if (store.selectedPlanet || store.selectedExoplanet || store.cameraTarget) {
          store.selectPlanet(null);
          store.selectExoplanet(null);
          store.clearCameraTarget();
          _rotVelocity.x = 0;
          _rotVelocity.y = 0;
          handled = true;
        } else if (store.focusedConstellation) {
          store.setFocusedConstellation(null);
          handled = true;
        } else if (store.activeScene.type !== 'galaxy') {
          store.swapToGalaxy();
          handled = true;
        }

        if (handled) {
          e.stopImmediatePropagation();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      refs.keysDown.current.delete(e.code);
      // Clear all keys when releasing from input (prevent stuck keys)
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        refs.keysDown.current.clear();
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp);

    return () => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // ── Single useFrame — calls phase handlers in order ──
  useFrame((_state, rawDt) => {
    // Clamp delta to 50ms max — prevents animation jumps when frameloop
    // switches from "never" to "always" (first frame has huge accumulated dt)
    const dt = Math.min(rawDt, 0.05);

    if (useAppStore.getState().activeScene.type === 'spacecraft-detail') return;

    // ── Intro: phase 1 = Bezier fly-in, phase 2 = orbit OR settle ──
    if (refs.cameraState.current === 'intro') {
      // Don't start fly-in until LandingPage is dismissed
      if (!useAppStore.getState().appEntered) {
        camera.position.set(0, 0, 0);
        camera.quaternion.copy(cameraQuat);
        return;
      }

      // First frame: decide fly-in target (origin or saved position)
      if (_introTime === 0) initIntroTarget();

      _introTime += dt;

      if (_introTime < INTRO_FLY_DURATION) {
        // Phase 1: fly-in along cubic Bezier (offset by _introCenter)
        const raw = _introTime / INTRO_FLY_DURATION;
        const t = 1 - (1 - raw) * (1 - raw); // quadratic ease-out
        const u = 1 - t;
        const uu = u * u;
        const uuu = uu * u;
        const tt = t * t;
        const ttt = tt * t;
        _introPos.set(
          uuu * _introP0.x + 3 * uu * t * _introP1.x + 3 * u * tt * _introP2.x + ttt * _introP3.x,
          uuu * _introP0.y + 3 * uu * t * _introP1.y + 3 * u * tt * _introP2.y + ttt * _introP3.y,
          uuu * _introP0.z + 3 * uu * t * _introP1.z + 3 * u * tt * _introP2.z + ttt * _introP3.z,
        );
        worldOffset.copy(_introPos).add(_introCenter);

        // Look toward center
        _introLookDir.subVectors(_introCenter, worldOffset).normalize();
        cameraQuat.setFromUnitVectors(_forward.set(0, 0, -1), _introLookDir);
      } else {
        // Phase 2: slow orbit around _introCenter (origin for new, saved pos for continue)
        const rx = worldOffset.x - _introCenter.x;
        const rz = worldOffset.z - _introCenter.z;
        const angle = INTRO_ORBIT_SPEED * dt;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        worldOffset.set(
          _introCenter.x + rx * cos + rz * sin,
          _introCenter.y + INTRO_Y,
          _introCenter.z - rx * sin + rz * cos,
        );

        // Look toward center
        _introLookDir.subVectors(_introCenter, worldOffset).normalize();
        cameraQuat.setFromUnitVectors(_forward.set(0, 0, -1), _introLookDir);
      }

      camera.position.set(0, 0, 0);
      camera.quaternion.copy(cameraQuat);
      return;
    }

    // ── Apply rotation inertia (free-flight only, not during follow/flight) ──
    if (
      !refs.followInitialized.current &&
      refs.cameraState.current === 'idle' &&
      (Math.abs(_rotVelocity.x) > ROT_EPSILON ||
        Math.abs(_rotVelocity.y) > ROT_EPSILON)
    ) {
      _euler.set(
        -_rotVelocity.y,
        -_rotVelocity.x,
        0,
        'YXZ',
      );
      _tmpQuat.setFromEuler(_euler);
      cameraQuat.multiply(_tmpQuat);
      cameraQuat.normalize();

      // Decay velocity only when not dragging (coast phase)
      if (!refs.isPointerDown.current) {
        const decay = Math.pow(ROT_DAMPING, dt / REF_DT);
        _rotVelocity.x *= decay;
        _rotVelocity.y *= decay;

        // Snap to zero to prevent infinite micro-drift
        if (Math.abs(_rotVelocity.x) < ROT_EPSILON) _rotVelocity.x = 0;
        if (Math.abs(_rotVelocity.y) < ROT_EPSILON) _rotVelocity.y = 0;
      }
    }

    handleFlightInit(refs);
    handleAligning(refs, dt);
    handlePausing(refs, dt);
    handleFlying(refs, dt, camera);
    handleFollow(refs, dt);
    handleWASD(refs, dt);
    handleRoll(refs, dt);

    camera.position.set(0, 0, 0);
    camera.quaternion.copy(cameraQuat);
  });

  return null;
}
