import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5174,
    proxy: {
      '/osm-tiles': {
        target: 'https://tile.openstreetmap.org',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/osm-tiles/, ''),
        headers: {
          'User-Agent': 'SolarSystemExplorer/1.0 (educational project)',
          'Referer': 'https://www.openstreetmap.org/',
        },
      },
      '/topo-tiles': {
        target: 'https://a.tile.opentopomap.org',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/topo-tiles/, ''),
        headers: {
          'User-Agent': 'SolarSystemExplorer/1.0 (educational project)',
        },
      },
      '/hot-tiles': {
        target: 'https://a.tile.openstreetmap.fr',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/hot-tiles/, '/hot'),
        headers: {
          'User-Agent': 'SolarSystemExplorer/1.0 (educational project)',
        },
      },
      '/cycle-tiles': {
        target: 'https://a.tile.openstreetmap.fr',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/cycle-tiles/, '/cyclosm'),
        headers: {
          'User-Agent': 'SolarSystemExplorer/1.0 (educational project)',
        },
      },
      // NASA GIBS — satellite imagery overlays (clouds, SST, snow, fires, etc.)
      '/gibs-tiles': {
        target: 'https://gibs.earthdata.nasa.gov',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/gibs-tiles/, '/wmts/epsg3857/best'),
      },
    },
  },
})
