/** Prepend Vite's base URL to a static asset path. */
const BASE = import.meta.env.BASE_URL; // '/galaxy-navigator/' in prod, '/' in dev
export const assetPath = (path: string): string => {
  // Remove leading slash to avoid double slashes
  const clean = path.startsWith('/') ? path.slice(1) : path;
  return `${BASE}${clean}`;
};
