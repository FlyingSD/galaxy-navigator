import { useFrame } from '@react-three/fiber';
import { tickSimTime } from '../core/simTime';

/**
 * Invisible R3F component — advances simulation time every frame.
 * Mount once inside <Canvas>. No visual output.
 */
export function SimTimeTick() {
  useFrame((_, delta) => {
    // Clamp delta to avoid huge jumps when tab regains focus
    tickSimTime(Math.min(delta, 0.1));
  });
  return null;
}
