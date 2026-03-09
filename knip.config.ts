import type { KnipConfig } from 'knip';

const config: KnipConfig = {
  project: ['src/**/*.{ts,tsx}'],
  ignore: [
    // Temporarily disabled components — will be refactored in Phase 5
    'src/components/Satellite.tsx',
    'src/components/Satellites.tsx',
  ],
  ignoreDependencies: [
    'three-starmap', // will be used in Phase 3 (galaxy stars)
    '@testing-library/react', // will be used for component tests
    'lint-staged', // used via npx in husky pre-commit hook
  ],
};

export default config;
