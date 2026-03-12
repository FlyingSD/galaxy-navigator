import { MilkyWayBackground } from './MilkyWayBackground';
import { Starfield } from './Starfield';
import { ConstellationLines } from './ConstellationLines';
import { StarLabels } from './StarLabels';
import { ConstellationLabels } from './ConstellationLabels';
import { SunBeacon } from './SunBeacon';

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
  return (
    <>
      <MilkyWayBackground />
      <Starfield />
      <ConstellationLines />
      {showStarLabels && <StarLabels />}
      {showConstellationLabels && <ConstellationLabels />}
      {showSunBeacon && <SunBeacon />}
    </>
  );
}
