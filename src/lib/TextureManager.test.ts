import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock THREE.TextureLoader before importing TextureManager
const mockDispose = vi.fn();
const mockLoad = vi.fn();

vi.mock('three', () => {
  class MockTextureLoader {
    load = mockLoad;
  }
  return {
    TextureLoader: MockTextureLoader,
    Texture: class {},
  };
});

// Must import after vi.mock
const { textureManager } = await import('./TextureManager');

describe('TextureManager', () => {
  beforeEach(() => {
    textureManager.disposeAll();
    mockLoad.mockReset();
    mockDispose.mockReset();

    // Default mock: call onLoad immediately with a fake texture
    mockLoad.mockImplementation((_path: string, onLoad: (t: { dispose: () => void }) => void) => {
      onLoad({ dispose: mockDispose });
    });
  });

  it('returns cached texture on second load', async () => {
    const t1 = await textureManager.load('/a.jpg');
    const t2 = await textureManager.load('/a.jpg');

    expect(t1).toBe(t2);
    expect(mockLoad).toHaveBeenCalledOnce();
  });

  it('evicts LRU texture when exceeding 16', async () => {
    // Load 17 textures — the first should be evicted
    for (let i = 0; i < 17; i++) {
      await textureManager.load(`/tex${String(i)}.jpg`);
      // Release immediately so refCount = 0 after decrement
      textureManager.release(`/tex${String(i)}.jpg`);
    }

    expect(mockDispose).toHaveBeenCalled();
  });

  it('does not evict textures with active refCount', async () => {
    // Load 16 textures, keep all refs
    for (let i = 0; i < 16; i++) {
      await textureManager.load(`/tex${String(i)}.jpg`);
    }

    // Load 17th — should try to evict but all have refCount > 0
    await textureManager.load('/tex17.jpg');

    // No textures should have been disposed since all have refCount > 0
    expect(mockDispose).not.toHaveBeenCalled();
  });

  it('disposeAll clears everything', async () => {
    await textureManager.load('/a.jpg');
    await textureManager.load('/b.jpg');

    textureManager.disposeAll();

    expect(mockDispose).toHaveBeenCalledTimes(2);
    expect(textureManager.size).toBe(0);
  });

  it('warns for textures exceeding resolution limit', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    mockLoad.mockImplementation(
      (_path: string, onLoad: (t: { dispose: () => void; image: HTMLImageElement }) => void) => {
        const img = { width: 2048, height: 2048 } as HTMLImageElement;
        onLoad({ dispose: mockDispose, image: img });
      },
    );

    await textureManager.load('/big.jpg');

    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('2048x2048'));

    warnSpy.mockRestore();
  });
});
