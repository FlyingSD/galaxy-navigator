// import { MilkyWayBackground } from './MilkyWayBackground';
import { Starfield } from './Starfield';
import { Nebulae } from './Nebulae';
import { StarLabels } from './StarLabels';
import { ConstellationLabels } from './ConstellationLabels';
import { StarInteraction } from './StarInteraction';
import { SunBeacon } from './SunBeacon';
import { ShootingStars } from './ShootingStars';
import { useAppStore } from '../stores/useAppStore';

interface SpaceBackdropProps {
  /** Show the Sun beacon point (useful when away from solar system) */
  showSunBeacon?: boolean;
  /** Show clickable star labels */
  showStarLabels?: boolean;
  /** Show clickable constellation labels */
  showConstellationLabels?: boolean;
}

/**
 * Shared cosmic environment — the galaxy backdrop visible from any scene.
 * Renders starfield, constellation lines, labels, and background.
 * Each scene composes this with its own local content (planets, star systems, etc.)
 */
export function SpaceBackdrop({
  showSunBeacon = true,
  showStarLabels = true,
  showConstellationLabels = true,
}: SpaceBackdropProps) {
  const showConstellations = useAppStore((s) => s.showConstellations);

  return (
    <>
      {/* <MilkyWayBackground /> */}
      <Starfield />
      <Nebulae />
      {showStarLabels && <StarLabels />}
      {showStarLabels && <StarInteraction />}
      {/* ConstellationLabels moved outside WorldGroup (SolarSystem.tsx) to align with lines */}
      <ShootingStars />
      {showSunBeacon && <SunBeacon />}
    </>
  );
}
