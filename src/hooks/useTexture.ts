import { useState, useEffect } from 'react';
import type * as THREE from 'three';
import { textureManager } from '../lib/TextureManager';

/**
 * Load a texture through TextureManager with automatic caching,
 * LRU eviction, and cleanup on unmount.
 */
export function useManagedTexture(path: string): THREE.Texture | null {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    if (!path) return;

    let cancelled = false;

    textureManager.load(path).then(
      (tex) => {
        if (!cancelled) {
          tex.needsUpdate = true;
          setTexture(tex);
        }
      },
      (err: unknown) => {
        console.error(`[useManagedTexture] Failed to load ${path}:`, err);
      },
    );

    return () => {
      cancelled = true;
      textureManager.release(path);
    };
  }, [path]);

  if (path) {
    textureManager.touch(path);
  }

  return texture;
}
