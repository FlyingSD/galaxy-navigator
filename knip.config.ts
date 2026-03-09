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
  ],
  ignoreDependencies: [
    '@testing-library/react', // will be used for component tests
    'lint-staged', // used via npx in husky pre-commit hook
  ],
};

export default config;
