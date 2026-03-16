import { Environment } from '@react-three/drei';

/**
 * Space background — Milky Way panorama via drei Environment.
 * Automatically follows camera, handles render order, disposal.
 *
 * TODO: Add procedural nebula cubemap layer (generateSpaceSkybox)
 * via Environment's children prop or second Environment with lower intensity.
 */
export function Nebulae() {
  return (
    <Environment files="/textures/cosmos/milkyway_4k.jpg" background backgroundIntensity={0.85} />
  );
}
