import { Starfield } from './Starfield';
import { GaiaStarfield } from './GaiaStarfield';
import { ProceduralGalaxy } from './ProceduralGalaxy';
import { StarLabels } from './StarLabels';
import { SunBeacon } from './SunBeacon';

interface SpaceBackdropProps {
  /** Show the Sun beacon point (useful when away from solar system) */
  showSunBeacon?: boolean;
  /** Show clickable star labels */
  showStarLabels?: boolean;
}

/**
 * World-positioned backdrop elements — real 3D positions, inside the world group.
 * Sky-shell elements (MilkyWay, AmbientStars) are mounted separately outside the world group.
 */
export function SpaceBackdrop({
  showSunBeacon = true,
  showStarLabels = true,
}: SpaceBackdropProps) {
  return (
    <>
      <Starfield />
      <GaiaStarfield />
      <ProceduralGalaxy />
      {showStarLabels && <StarLabels />}
      {showSunBeacon && <SunBeacon />}
    </>
  );
}
