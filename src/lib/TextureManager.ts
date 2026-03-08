import * as THREE from 'three';

interface TextureEntry {
  texture: THREE.Texture;
  refCount: number;
  lastAccess: number;
}

const MAX_TEXTURES = 16;
const MAX_RESOLUTION = 1024;

class TextureManager {
  private cache = new Map<string, TextureEntry>();
  private loader = new THREE.TextureLoader();

  load(path: string): Promise<THREE.Texture> {
    const existing = this.cache.get(path);
    if (existing) {
      existing.refCount++;
      existing.lastAccess = Date.now();
      return Promise.resolve(existing.texture);
    }

    return new Promise((resolve, reject) => {
      this.loader.load(
        path,
        (texture) => {
          const img = texture.image as { width?: number; height?: number } | undefined;
          if (img && ((img.width ?? 0) > MAX_RESOLUTION || (img.height ?? 0) > MAX_RESOLUTION)) {
            console.warn(
              `[TextureManager] ${path} is ${String(img.width)}x${String(img.height)}, exceeds ${String(MAX_RESOLUTION)}px limit`,
            );
          }

          this.cache.set(path, {
            texture,
            refCount: 1,
            lastAccess: Date.now(),
          });

          if (this.cache.size > MAX_TEXTURES) {
            this.evict();
          }

          resolve(texture);
        },
        undefined,
        reject,
      );
    });
  }

  touch(path: string): void {
    const entry = this.cache.get(path);
    if (entry) {
      entry.lastAccess = Date.now();
    }
  }

  release(path: string): void {
    const entry = this.cache.get(path);
    if (!entry) return;

    entry.refCount--;

    if (entry.refCount <= 0 && this.cache.size > MAX_TEXTURES) {
      entry.texture.dispose();
      this.cache.delete(path);
    }
  }

  evict(): void {
    let oldest: [string, TextureEntry] | null = null;

    for (const entry of this.cache.entries()) {
      if (entry[1].refCount > 0) continue;
      if (!oldest || entry[1].lastAccess < oldest[1].lastAccess) {
        oldest = entry;
      }
    }

    if (oldest) {
      oldest[1].texture.dispose();
      this.cache.delete(oldest[0]);
    }
  }

  disposeAll(): void {
    for (const entry of this.cache.values()) {
      entry.texture.dispose();
    }
    this.cache.clear();
  }

  /** Exposed for testing */
  get size(): number {
    return this.cache.size;
  }
}

export const textureManager = new TextureManager();
