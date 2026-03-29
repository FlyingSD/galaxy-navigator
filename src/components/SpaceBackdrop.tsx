// import { MilkyWayBackground } from './MilkyWayBackground';
import { Starfield } from './Starfield';
import { Nebulae } from './Nebulae';
import { StarLabels } from './StarLabels';
// ConstellationLabels → moved to SolarSystem.tsx (outside WorldGroup)
import { StarInteraction } from './StarInteraction';
import { SunBeacon } from './SunBeacon';
import { ShootingStars } from './ShootingStars';

interface SpaceBackdropProps {
  /** Show the Sun beacon point (useful when away from solar system) */
  showSunBeacon?: boolean;
  /** Show clickable star labels */
  showStarLabels?: boolean;
}

/**
 * Shared cosmic environment — the galaxy backdrop visible from any scene.
 * Renders starfield, constellation lines, labels, and background.
 * Each scene composes this with its own local content (planets, star systems, etc.)
 */
export function SpaceBackdrop({
  showSunBeacon = true,
  showStarLabels = true,
}: SpaceBackdropProps) {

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
