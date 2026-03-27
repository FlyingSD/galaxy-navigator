/**
 * ═══════════════════════════════════════════════════════════
 * INTEGRATION EXAMPLE — MilkyWay Explorer
 * 
 * This is NOT a runnable file. It shows how to wire
 * SingularityAxis into your R3F + Zustand stack.
 * ═══════════════════════════════════════════════════════════
 */

import { Canvas } from '@react-three/fiber';
import { SingularityAxis } from './singularity-axis';
import type { AxisNode, AxisCallbacks } from './singularity-axis';
import { useCelestialStore } from '@/stores/celestialStore'; // your store

// ─── 1. MAP YOUR STORE TO AxisNode ─────────────────────────
//
// You already have a tree in your celestial store. Map it:
//
// function buildAxisTree(store): AxisNode {
//   return {
//     id: 'root',
//     label: 'ГАЛАКТИКА',
//     children: [
//       {
//         id: 'solar',
//         label: 'СЛЪНЧЕВА СИСТЕМА',
//         icon: '☀️',
//         children: store.planets.map(p => ({
//           id: p.id,
//           label: p.nameBg,
//           icon: p.emoji,
//           type: 'planet',
//           children: [
//             ...p.moons.map(m => ({
//               id: m.id, label: m.nameBg, icon: '🌙', type: 'moon',
//             })),
//             ...p.missions.map(m => ({
//               id: m.id, label: m.name, icon: '🛰️', type: 'mission',
//             })),
//           ],
//         })),
//       },
//       {
//         id: 'constellations',
//         label: 'СЪЗВЕЗДИЯ',
//         icon: '✦',
//         children: store.constellations.map(c => ({
//           id: c.id,
//           label: c.nameBg,
//           icon: c.isZodiac ? c.zodiacSymbol : '✦',
//           type: 'constellation',
//           group: c.hemisphere, // 'С' | 'Ю' | 'З'
//           children: c.stars.map(s => ({
//             id: s.id, label: s.nameBg, icon: '★', type: 'star',
//           })),
//         })),
//       },
//       {
//         id: 'deepspace',
//         label: 'ДЪЛБОК КОСМОС',
//         icon: '🌀',
//         children: store.deepSpaceObjects.map(d => ({
//           id: d.id, label: d.nameBg, icon: '🌀', type: 'dso',
//         })),
//       },
//     ],
//   };
// }

// ─── 2. CALLBACKS — SYNC WITH 3D SCENE ─────────────────────

function App() {
  // const store = useCelestialStore();
  // const axisTree = useMemo(() => buildAxisTree(store), [store]);

  const callbacks: AxisCallbacks = {
    onScrollFocus: (item, depth) => {
      // Soft camera look-at — don't lock, just orient
      // store.setCameraTarget(item.id, { soft: true });
      console.log('scroll focus:', item.id, 'depth:', depth);
    },

    onItemClick: (item, depth) => {
      // Open Codex + camera lock
      // store.setSelectedObject(item.id);
      // store.setCameraTarget(item.id, { lock: true });
      console.log('click:', item.id);
    },

    onDrillDown: (item, depth) => {
      // Camera fly-to + Voronoi Globe drill
      // store.flyTo(item.id);
      // store.globeDrill(item.id);
      console.log('drill:', item.id);
    },

    onBackStep: (depth) => {
      // Camera pull-back + Globe un-drill
      // store.pullBack(depth);
      // store.globeBack();
      console.log('back to depth:', depth);
    },

    onHoverPreview: (id) => {
      // Dim/highlight 3D scene for root categories
      // store.setPreviewHighlight(id);
      console.log('hover preview:', id);
    },
  };

  return (
    <div style={{ width: '100vw', height: '100vh', position: 'relative' }}>
      {/* Three.js scene — fullscreen, z-index 0 */}
      <Canvas
        style={{ position: 'absolute', inset: 0, zIndex: 0 }}
        camera={{ position: [0, 0, 50], fov: 60 }}
      >
        {/* Your scene: stars, planets, constellations, nebulae */}
        <ambientLight intensity={0.3} />
        {/* <CelestialScene /> */}
      </Canvas>

      {/* SingularityAxis — HTML overlay, z-index 10 */}
      {/* pointerEvents: none on root, auto on interactive parts */}
      <SingularityAxis
        root={{
          id: 'root',
          label: 'ГАЛАКТИКА',
          children: [], // replace with axisTree.children
        }}
        callbacks={callbacks}
      />

      {/* Voronoi Globe toggle — M key */}
      {/* <VoronoiGlobe /> */}
    </div>
  );
}

export default App;
