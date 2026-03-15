import type { KnipConfig } from 'knip';

const config: KnipConfig = {
  project: ['src/**/*.{ts,tsx}'],
  ignore: [
    // Temporarily disabled components — will be refactored in Phase 5
    'src/components/Satellite.tsx',
    'src/components/Satellites.tsx',
    // Type declarations — consumed by TypeScript compiler, not direct imports
    'src/types/glsl.d.ts',
    'src/types/three-starmap.d.ts',
    // Viewpoint computation — will be imported by StarDetail remote starfield (Phase 3)
    'src/core/starViewpoint.ts',
  ],
  rules: {
    exports: 'warn',
    types: 'warn',
  },
  ignoreDependencies: [
    'lint-staged', // used via npx in husky pre-commit hook
    'three-mesh-bvh', // planned for Phase 2 — BVH/octree raycasting
    '@napi-rs/canvas', // used in scripts/fetch-exoplanets.mjs (not in src/)
  ],
};

export default config;
