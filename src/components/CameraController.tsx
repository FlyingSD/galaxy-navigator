import { useRef, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useAppStore } from '../stores/useAppStore';
import {
  worldOffset,
  cameraQuat,
  lastFlightDirection,
  saveGalaxyCamera,
  isGalaxyCameraSaved,
  dragState,
  flightState,
  flightQuat,
  loadingGate,
} from '../core/floatingOrigin';
import { sCurve } from '../core/sCurve';
import { debugLog } from '../core/debugLog';
import type { CameraState } from '../core/types';

// Scratch vectors — zero allocations in useFrame
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _euler = new THREE.Euler();
const _flightStart = new THREE.Vector3();
const _flightEnd = new THREE.Vector3();
const _flightCurrent = new THREE.Vector3();
const _lookStart = new THREE.Quaternion();
const _lookEnd = new THREE.Quaternion();
const _lookDir = new THREE.Vector3();
const _tmpMat = new THREE.Matrix4();
const _sceneOrigin = new THREE.Vector3();
const _orbitTarget = new THREE.Vector3();
const _blendQuat = new THREE.Quaternion();
const _v3Zero = new THREE.Vector3();
const _v3Up = new THREE.Vector3(0, 1, 0);
const _tmpQuat = new THREE.Quaternion();

/** Distance from camera to the current scene's center (not world origin).
 *  Galaxy → origin (0,0,0). Star-detail → star's galaxyPosition. */
function localDistance(): number {
  const scene = useAppStore.getState().activeScene;
  if (scene.type === 'star-detail') {
    _sceneOrigin.set(...scene.galaxyPosition);
  } else {
    _sceneOrigin.set(0, 0, 0);
  }
  return _sceneOrigin.distanceTo(worldOffset);
}

// Mouse rotation sensitivity
const ROTATE_SPEED = 0.003;
// Q/E roll speed (radians per second)
const ROLL_SPEED = 1.5;
// WASD movement speed (scene units per second, scaled by distance)
const MOVE_SPEED = 15;

// Alignment phase: camera rotates to face target before moving
const ALIGN_DURATION = 1.5; // seconds
const PAUSE_MIN = 0.8; // minimum pause before warp (seconds)

export function CameraController() {
  const { camera } = useThree();
  const cameraState = useRef<CameraState>('idle');

  // Mouse state
  const isPointerDown = useRef(false);
  const lastPointerX = useRef(0);
  const lastPointerY = useRef(0);

  // Key state for Q/E roll
  const keysDown = useRef(new Set<string>());

  // Flight animation refs
  const flightProgress = useRef(0);
  const flightDuration = useRef(2.0);
  const flightStartPos = useRef(new THREE.Vector3());
  const flightEndPos = useRef(new THREE.Vector3());
  const flightStartQuat = useRef(new THREE.Quaternion());
  const flightEndQuat = useRef(new THREE.Quaternion());

  // Alignment phase refs
  const alignProgress = useRef(0);
  const alignStartQuat = useRef(new THREE.Quaternion());
  const alignEndQuat = useRef(new THREE.Quaternion());

  // Pause phase ref (dramatic beat before warp)
  const pauseProgress = useRef(0);

  // Swap tracking ref — prevents double-swap in flying phase
  const swapDone = useRef(false);

  // Planet follow state — orbit camera (spherical coords around target)
  const followInitialized = useRef(false);
  const followDistance = useRef(10);
  const followTheta = useRef(0.8); // horizontal angle (radians)
  const followPhi = useRef(0.4); // vertical angle (radians, 0=top, PI=bottom)
  const followBlend = useRef(0); // 0→1 smooth transition into orbit
  const followStartPos = useRef(new THREE.Vector3());
  const followStartQuat = useRef(new THREE.Quaternion());

  // Keep camera at origin and apply quaternion each frame
  useEffect(() => {
    camera.position.set(0, 0, 0);
    camera.quaternion.copy(cameraQuat);
  }, [camera]);

  // Input handlers
  useEffect(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return;

    // --- Mouse drag: rotate camera (left OR right button) ---
    const onPointerDown = (e: PointerEvent) => {
      if (useAppStore.getState().activeScene.type === 'spacecraft-detail') return;
      if (e.button === 0 || e.button === 2) {
        isPointerDown.current = true;
        lastPointerX.current = e.clientX;
        lastPointerY.current = e.clientY;
        dragState.distance = 0; // reset drag tracking
      }
    };

    // Prevent context menu on right-click (we use it for rotation)
    const onContextMenu = (e: Event) => e.preventDefault();

    const onPointerMove = (e: PointerEvent) => {
      if (!isPointerDown.current) return;

      const dx = e.clientX - lastPointerX.current;
      const dy = e.clientY - lastPointerY.current;
      lastPointerX.current = e.clientX;
      lastPointerY.current = e.clientY;

      // Accumulate drag distance (used by Billboard click handlers)
      dragState.distance += Math.abs(dx) + Math.abs(dy);

      if (followInitialized.current) {
        // Orbit camera: drag changes spherical angles around target
        followTheta.current -= dx * ROTATE_SPEED;
        followPhi.current = Math.max(
          0.1,
          Math.min(Math.PI - 0.1, followPhi.current - dy * ROTATE_SPEED),
        );
      } else {
        // Free camera: rotate quaternion — yaw around world Y, pitch around local X
        _euler.set(-dy * ROTATE_SPEED, -dx * ROTATE_SPEED, 0, 'YXZ');
        _tmpQuat.setFromEuler(_euler);
        cameraQuat.multiply(_tmpQuat);
        cameraQuat.normalize();
      }
    };

    const onPointerUp = () => {
      isPointerDown.current = false;
    };

    // --- Scroll: fly forward/backward (or zoom when following planet) ---
    const onWheel = (e: WheelEvent) => {
      if (useAppStore.getState().activeScene.type === 'spacecraft-detail') return;
      e.preventDefault();

      // Planet follow mode: scroll = zoom in/out around planet
      const store = useAppStore.getState();
      if (store.cameraTarget && followInitialized.current) {
        const zoomDelta = Math.sign(e.deltaY) * 0.15;
        const r = store.cameraTarget.radius;
        const minDist = Math.max(r * 2.5, 0.05); // close-up for spacecraft, safe for planets
        const maxDist = store.cameraTarget.radius * 20 + 50;
        followDistance.current = Math.max(
          minDist,
          Math.min(maxDist, followDistance.current * (1 + zoomDelta)),
        );
        return;
      }

      // Get forward direction from camera quaternion
      _forward.set(0, 0, -1).applyQuaternion(cameraQuat);

      // Adaptive speed: local distance from scene center (star-detail uses star pos, galaxy uses origin)
      const distLocal = localDistance();
      const speedScale = Math.max(1, Math.min(distLocal * 0.002, 50));
      const raw = Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 150);
      let speed = raw * -0.05 * speedScale;

      // Exponential dampening beyond star field — rubber band effect
      const SOFT_LIMIT = 250_000;
      const HARD_LIMIT = 400_000;
      if (distLocal > SOFT_LIMIT) {
        const excess = (distLocal - SOFT_LIMIT) / 50_000;
        speed *= Math.exp(-excess * 3);
      }

      // Move world offset
      worldOffset.addScaledVector(_forward, speed);

      // Safety net — absolute maximum distance
      const newDist = worldOffset.length();
      if (newDist > HARD_LIMIT) {
        worldOffset.multiplyScalar(HARD_LIMIT / newDist);
      }
    };

    // --- Keyboard (use e.code for layout-independent physical keys) ---
    const onKeyDown = (e: KeyboardEvent) => {
      keysDown.current.add(e.code);

      // Prevent Space from scrolling the page
      if (e.code === 'Space') e.preventDefault();

      if (e.key === 'Escape') {
        const store = useAppStore.getState();
        let handled = false;

        // Priority 1: Cancel active flight
        if (
          cameraState.current === 'flying' ||
          cameraState.current === 'aligning' ||
          cameraState.current === 'pausing'
        ) {
          cameraState.current = 'idle';
          flightState.intensity = 0;
          store.setFlyTarget(null);
          handled = true;
        }
        // Priority 2: Release planet follow (clear both together)
        else if (store.selectedPlanet || store.cameraTarget) {
          store.selectPlanet(null);
          store.clearCameraTarget();
          handled = true;
        }
        // Priority 3: Clear constellation focus
        else if (store.focusedConstellation) {
          store.setFocusedConstellation(null);
          handled = true;
        }
        // Priority 4: Exit detail view → back to galaxy
        else if (store.activeScene.type === 'constellation-detail') {
          store.swapToGalaxy();
          handled = true;
        } else if (store.activeScene.type === 'star-detail') {
          store.swapToGalaxy();
          handled = true;
        } else if (store.activeScene.type === 'spacecraft-detail') {
          store.swapToGalaxy();
          handled = true;
        }

        if (handled) {
          e.stopImmediatePropagation();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysDown.current.delete(e.code);
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown, true); // capture phase — runs before StarInteraction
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

  useFrame((_state, dt) => {
    // Spacecraft detail view has its own OrbitControls — skip all camera logic
    if (useAppStore.getState().activeScene.type === 'spacecraft-detail') return;

    const { flyTarget, setFlyTarget, cameraTarget } = useAppStore.getState();

    // --- Init: prepare flight data when a new flyTarget arrives ---
    // Approach fly-tos skip alignment+pause (camera already facing the right way)
    const isInitReady =
      cameraState.current !== 'flying' &&
      cameraState.current !== 'aligning' &&
      cameraState.current !== 'pausing';

    if (flyTarget && isInitReady) {
      // Pre-save galaxy camera BEFORE flight starts (for correct return position)
      if (flyTarget.systemId && !isGalaxyCameraSaved()) {
        const { activeScene } = useAppStore.getState();
        if (activeScene.type === 'galaxy') {
          saveGalaxyCamera();
        }
      }

      // Prepare flight data
      flightProgress.current = 0;
      flightStartPos.current.copy(worldOffset);
      flightEndPos.current.copy(flyTarget.position);
      flightStartQuat.current.copy(cameraQuat);

      // Compute end orientation (look at the target from end position)
      if (flyTarget.lookAt) {
        _lookDir.copy(flyTarget.lookAt).sub(flyTarget.position).normalize();
      } else {
        _lookDir.copy(flyTarget.position).negate().normalize();
      }
      _v3Zero.set(0, 0, 0);
      _v3Up.set(0, 1, 0);
      _tmpMat.lookAt(_v3Zero, _lookDir, _v3Up);
      flightEndQuat.current.setFromRotationMatrix(_tmpMat);

      const distance = flightStartPos.current.distanceTo(flightEndPos.current);
      // Longer flights for immersive warp: 4s (close) → 18s (far galaxy hops)
      const raw = Math.log10(distance + 1) * 4.5;
      flightDuration.current = Math.max(4.0, Math.min(18.0, raw));

      // Pre-mount content for shader compilation (visible=false via SolarSystem.tsx gates)
      swapDone.current = false;
      if (!flyTarget.isApproach) {
        const needsCompile = !!(flyTarget.systemId || flyTarget.constellationAbbr);
        loadingGate.ready = !needsCompile;

        if (flyTarget.systemId) {
          const store = useAppStore.getState();
          const gp = flyTarget.galaxyPosition ?? ([0, 0, 0] as [number, number, number]);
          const alreadyMounted =
            store.viewingStar === flyTarget.systemId ||
            store.pendingStarSystem === flyTarget.systemId;

          if (!alreadyMounted) {
            if (store.activeScene.type === 'galaxy') {
              store.setViewingStar(flyTarget.systemId, gp);
            } else if (store.activeScene.type === 'star-detail') {
              const activeId = store.activeScene.systemId;
              if (store.viewingStar !== activeId) {
                store.setViewingStar(flyTarget.systemId, gp);
              } else {
                store.setPendingStarSystem(flyTarget.systemId, gp);
              }
            }
            debugLog(`pre-mount → ${flyTarget.systemId}`);
          }
        }

        if (flyTarget.constellationAbbr) {
          const store = useAppStore.getState();
          if (store.viewingConstellation !== flyTarget.constellationAbbr) {
            store.setViewingConstellation(flyTarget.constellationAbbr);
            debugLog(`pre-mount → constellation ${flyTarget.constellationAbbr}`);
          }
        }
      }

      // Approach flights skip alignment+pause — straight to flying with deceleration
      const label = flyTarget.label ?? flyTarget.systemId ?? 'target';
      if (flyTarget.isApproach) {
        flightState.intensity = 1; // start at full warp, will ramp down
        flightQuat.copy(cameraQuat); // tunnel aligned to current camera direction
        cameraState.current = 'flying';
        debugLog(`approach → ${label} (${flightDuration.current.toFixed(1)}s)`);
      } else {
        // Normal flight: first align camera toward target
        _lookDir.copy(flyTarget.position).sub(worldOffset).normalize();
        _v3Zero.set(0, 0, 0);
        _v3Up.set(0, 1, 0);
        _tmpMat.lookAt(_v3Zero, _lookDir, _v3Up);
        alignStartQuat.current.copy(cameraQuat);
        alignEndQuat.current.setFromRotationMatrix(_tmpMat);
        flightQuat.setFromRotationMatrix(_tmpMat); // tunnel aligned to flight direction
        alignProgress.current = 0;
        cameraState.current = 'aligning';
        debugLog(`aligning → ${label} (${flightDuration.current.toFixed(1)}s)`);
      }
    }

    // --- Phase 1: Alignment — slerp camera to face target, no movement ---
    if (cameraState.current === 'aligning' && flyTarget) {
      alignProgress.current += dt / ALIGN_DURATION;
      const at = Math.min(alignProgress.current, 1);
      const eased = sCurve(at);

      // Rotate camera toward target direction (no movement)
      if (!isPointerDown.current) {
        _lookStart.copy(alignStartQuat.current);
        _lookEnd.copy(alignEndQuat.current);
        cameraQuat.slerpQuaternions(_lookStart, _lookEnd, eased);
      }

      // Alignment done → pause before warp
      if (at >= 1) {
        flightStartQuat.current.copy(cameraQuat);
        pauseProgress.current = 0;
        cameraState.current = 'pausing';
        debugLog('pausing');
      }
    }

    // --- Phase 2: Pause — dramatic beat, wait for content ready ---
    if (cameraState.current === 'pausing' && flyTarget) {
      pauseProgress.current += dt;
      if (pauseProgress.current >= PAUSE_MIN && loadingGate.ready) {
        cameraState.current = 'flying';
        debugLog('flying (warp)');
      } else if (pauseProgress.current > 3) {
        // Safety: if stuck >3s, log state and force-continue
        console.warn(
          '[flight] pause stuck! loadingGate.ready=',
          loadingGate.ready,
          'pause=',
          pauseProgress.current.toFixed(1),
        );
        loadingGate.ready = true;
      }
    }

    // --- Phase 3: Flying — move toward target ---
    if (cameraState.current === 'flying' && flyTarget) {
      flightProgress.current += dt / flightDuration.current;
      const t = Math.min(flightProgress.current, 1);
      const eased = sCurve(t);

      // Dynamic ramp: full intensity in ~2s or 30% of flight (whichever is shorter)
      const rampFrac = Math.max(0.1, Math.min(0.3, 2.0 / flightDuration.current));
      // Swap after cruise at full warp (~3s cruise + ramp buildup).
      // Gives cinematic warp tunnel experience before scene change.
      const CRUISE_TIME = 3.0;
      const swapFrac = Math.min(0.5, rampFrac + CRUISE_TIME / flightDuration.current);

      // Warp particle intensity curve depends on flight type:
      // Normal (departure): 0→1→0 (ramp up, cruise, ramp down)
      // Approach (arrival):  1→0   (decelerate from warp)
      // Spacecraft:          0     (no warp, just fly smoothly)
      if (flyTarget.spacecraftId) {
        flightState.intensity = 0;
      } else if (flyTarget.isApproach) {
        flightState.intensity = sCurve(1 - t);
      } else if (t < rampFrac) {
        flightState.intensity = sCurve(t / rampFrac);
      } else if (t > 0.8) {
        flightState.intensity = sCurve((1 - t) / 0.2);
      } else {
        flightState.intensity = 1;
      }

      // Interpolate world offset (= camera virtual position)
      _flightStart.copy(flightStartPos.current);
      _flightEnd.copy(flightEndPos.current);
      _flightCurrent.lerpVectors(_flightStart, _flightEnd, eased);
      worldOffset.copy(_flightCurrent);

      // Interpolate camera rotation (slerp) — only if NOT dragging
      // User can look around freely during flight (like a passenger)
      if (!isPointerDown.current) {
        _lookStart.copy(flightStartQuat.current);
        _lookEnd.copy(flightEndQuat.current);
        cameraQuat.slerpQuaternions(_lookStart, _lookEnd, eased);
      }

      // Scene swap when warp is at full intensity (t≥rampFrac → intensity=1).
      // Pre-mount + loadingGate already ensured content is compiled during pause.
      // Waiting for full warp masks the scene jump visually.
      if (flyTarget.systemId && !swapDone.current && t >= swapFrac) {
        const store = useAppStore.getState();
        const alreadyActive =
          store.activeScene.type === 'star-detail' &&
          store.activeScene.systemId === flyTarget.systemId;

        if (!alreadyActive) {
          lastFlightDirection.copy(flyTarget.position).sub(flightStartPos.current).normalize();
          const gp = flyTarget.galaxyPosition ?? ([0, 0, 0] as [number, number, number]);
          debugLog(`swap → star-detail ${flyTarget.systemId}`);
          store.swapToStarSystem(flyTarget.systemId, gp);
          cameraState.current = 'idle';
          camera.position.set(0, 0, 0);
          camera.quaternion.copy(cameraQuat);
          swapDone.current = true;
          return;
        }
        swapDone.current = true;
      }

      // Constellation swap at full warp intensity
      if (flyTarget.constellationAbbr && !swapDone.current && t >= swapFrac) {
        const store = useAppStore.getState();
        const alreadyActive =
          store.activeScene.type === 'constellation-detail' &&
          store.activeScene.abbr === flyTarget.constellationAbbr;

        if (!alreadyActive) {
          debugLog(`swap → constellation-detail ${flyTarget.constellationAbbr}`);
          store.swapToConstellation(flyTarget.constellationAbbr);
          setFlyTarget(null);
          flightState.intensity = 0;
          cameraState.current = 'idle';
          camera.position.set(0, 0, 0);
          camera.quaternion.copy(cameraQuat);
          swapDone.current = true;
          return;
        }
        swapDone.current = true;
      }

      // Spacecraft swap — at arrival (no warp, swap near end of flight)
      if (flyTarget.spacecraftId && !swapDone.current && t >= 0.95) {
        const store = useAppStore.getState();
        const alreadyActive =
          store.activeScene.type === 'spacecraft-detail' &&
          store.activeScene.spacecraftId === flyTarget.spacecraftId;

        if (!alreadyActive) {
          store.swapToSpacecraft(flyTarget.spacecraftId);
        }
        setFlyTarget(null);
        cameraState.current = 'idle';
        flightState.intensity = 0;
        swapDone.current = true;
        return;
      }

      if (t >= 1) {
        debugLog('arrived (idle)');
        setFlyTarget(null);
        cameraState.current = 'idle';
        flightState.intensity = 0;
      }
    }

    // --- Planet follow (orbit camera locked on planet) ---
    if (cameraTarget && cameraState.current === 'idle') {
      const tp = cameraTarget.position;
      const r = cameraTarget.radius;
      const orbitDist = r >= 0.3 ? r * 4 + 2 : r * 3;

      if (!followInitialized.current) {
        followDistance.current = orbitDist;
        followBlend.current = 0;
        // Save current camera state for smooth transition
        followStartPos.current.copy(worldOffset);
        followStartQuat.current.copy(cameraQuat);
        // Initialize spherical angles from current camera→planet direction
        _lookDir.copy(worldOffset).sub(tp);
        if (_lookDir.lengthSq() < 0.001) _lookDir.set(0.5, 0.4, 0.7);
        followTheta.current = Math.atan2(_lookDir.x, _lookDir.z);
        followPhi.current = Math.acos(Math.max(-1, Math.min(1, _lookDir.y / _lookDir.length())));
        followInitialized.current = true;
      }

      // Target orbit position from spherical coords
      const sinPhi = Math.sin(followPhi.current);
      _orbitTarget.set(
        tp.x + followDistance.current * sinPhi * Math.sin(followTheta.current),
        tp.y + followDistance.current * Math.cos(followPhi.current),
        tp.z + followDistance.current * sinPhi * Math.cos(followTheta.current),
      );

      // Target quaternion: look at the planet (no allocations)
      _lookDir.copy(tp).sub(_orbitTarget).normalize();
      _v3Zero.set(0, 0, 0);
      _v3Up.set(0, 1, 0);
      _tmpMat.lookAt(_v3Zero, _lookDir, _v3Up);
      _blendQuat.setFromRotationMatrix(_tmpMat);

      // Blend phase: smooth transition from start → orbit
      if (followBlend.current < 1) {
        const BLEND_SPEED = 1.5; // ~0.67s
        followBlend.current = Math.min(1, followBlend.current + dt * BLEND_SPEED);
        const b = sCurve(followBlend.current);

        // Lerp: startPos → orbitTarget
        worldOffset.lerpVectors(followStartPos.current, _orbitTarget, b);
        // Slerp: startQuat → lookAtQuat
        cameraQuat.slerpQuaternions(followStartQuat.current, _blendQuat, b);
      } else {
        // Locked: directly set orbit position (no lerp = no jitter)
        worldOffset.copy(_orbitTarget);
        cameraQuat.copy(_blendQuat);
      }
    } else {
      followInitialized.current = false;
    }

    // --- WASD + Space/Shift movement (disabled during planet follow) ---
    const keys = keysDown.current;
    const isFollowing = cameraTarget && followInitialized.current;
    if (
      !isFollowing &&
      (keys.has('KeyW') ||
        keys.has('KeyS') ||
        keys.has('KeyA') ||
        keys.has('KeyD') ||
        keys.has('Space') ||
        keys.has('ShiftLeft') ||
        keys.has('ShiftRight'))
    ) {
      // Adaptive speed: local distance from scene center (same formula as scroll)
      const speedScale = Math.max(1, Math.min(localDistance() * 0.002, 50));
      const speed = MOVE_SPEED * speedScale * dt;

      // Forward/backward (W/S)
      if (keys.has('KeyW') || keys.has('KeyS')) {
        _forward.set(0, 0, -1).applyQuaternion(cameraQuat);
        const dir = keys.has('KeyW') ? 1 : -1;
        worldOffset.addScaledVector(_forward, dir * speed);
      }

      // Strafe left/right (A/D)
      if (keys.has('KeyA') || keys.has('KeyD')) {
        _right.set(1, 0, 0).applyQuaternion(cameraQuat);
        const dir = keys.has('KeyD') ? 1 : -1;
        worldOffset.addScaledVector(_right, dir * speed);
      }

      // Up/down (Space/Shift)
      if (keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight')) {
        _up.set(0, 1, 0).applyQuaternion(cameraQuat);
        const dir = keys.has('Space') ? 1 : -1;
        worldOffset.addScaledVector(_up, dir * speed);
      }

      // Safety net
      const newDist = worldOffset.length();
      if (newDist > 400_000) {
        worldOffset.multiplyScalar(400_000 / newDist);
      }
    }

    // --- Q/E roll ---
    if (keys.has('KeyQ') || keys.has('KeyE')) {
      const rollDir = keys.has('KeyQ') ? 1 : -1;
      _forward.set(0, 0, -1).applyQuaternion(cameraQuat);
      _tmpQuat.setFromAxisAngle(_forward, rollDir * ROLL_SPEED * dt);
      cameraQuat.premultiply(_tmpQuat);
      cameraQuat.normalize();
    }

    // --- Apply floating origin: camera always at (0,0,0) ---
    camera.position.set(0, 0, 0);
    camera.quaternion.copy(cameraQuat);
  });

  // No rendered element — pure logic
  return null;
}
