import { describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useDispose, useDisposeAll } from './useDispose';

describe('useDispose', () => {
  it('calls dispose on unmount', () => {
    const dispose = vi.fn();
    const resource = { dispose };

    const { unmount } = renderHook(() => useDispose(resource));
    expect(dispose).not.toHaveBeenCalled();

    unmount();
    expect(dispose).toHaveBeenCalledOnce();
  });

  it('handles null resource', () => {
    const { unmount } = renderHook(() => useDispose(null));
    expect(() => unmount()).not.toThrow();
  });
});

describe('useDisposeAll', () => {
  it('calls dispose on all resources on unmount', () => {
    const dispose1 = vi.fn();
    const dispose2 = vi.fn();
    const resources = [{ dispose: dispose1 }, { dispose: dispose2 }];

    const { unmount } = renderHook(() => useDisposeAll(resources));
    unmount();

    expect(dispose1).toHaveBeenCalledOnce();
    expect(dispose2).toHaveBeenCalledOnce();
  });

  it('handles null entries in array', () => {
    const dispose = vi.fn();
    const resources = [null, { dispose }];

    const { unmount } = renderHook(() => useDisposeAll(resources));
    unmount();

    expect(dispose).toHaveBeenCalledOnce();
  });
});
