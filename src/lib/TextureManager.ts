import * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';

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
  private ktx2Loader: KTX2Loader | null = null;
  /**
   * Must be called once with the WebGLRenderer so KTX2Loader can detect GPU format.
   */
  initKTX2(renderer: THREE.WebGLRenderer): void {
    if (this.ktx2Loader) return;
    this.ktx2Loader = new KTX2Loader();
    this.ktx2Loader.setTranscoderPath('/basis/');
    this.ktx2Loader.detectSupport(renderer);
  }

  load(path: string): Promise<THREE.Texture> {
    const existing = this.cache.get(path);
    if (existing) {
      existing.refCount++;
      existing.lastAccess = Date.now();
      return Promise.resolve(existing.texture);
    }

    const isKTX2 = path.endsWith('.ktx2');

    if (isKTX2 && this.ktx2Loader) {
      return this.loadKTX2(path);
    }

    return this.loadStandard(path);
  }

  private loadKTX2(path: string): Promise<THREE.Texture> {
    return new Promise((resolve, reject) => {
      this.ktx2Loader!.load(
        path,
        (texture) => {
          this.addToCache(path, texture);
          resolve(texture);
        },
        undefined,
        reject,
      );
    });
  }

  private loadStandard(path: string): Promise<THREE.Texture> {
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
          this.addToCache(path, texture);
          resolve(texture);
        },
        undefined,
        reject,
      );
    });
  }

  private addToCache(path: string, texture: THREE.Texture): void {
    this.cache.set(path, {
      texture,
      refCount: 1,
      lastAccess: Date.now(),
    });

    if (this.cache.size > MAX_TEXTURES) {
      this.evict();
    }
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
    if (this.ktx2Loader) {
      this.ktx2Loader.dispose();
      this.ktx2Loader = null;
    }
  }

  /** Exposed for testing */
  get size(): number {
    return this.cache.size;
  }
}

export const textureManager = new TextureManager();
