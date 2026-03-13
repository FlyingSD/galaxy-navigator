/**
 * Capture the current WebGL canvas as a JPEG data URL.
 * Requires `preserveDrawingBuffer: true` on the GL context.
 */
export function captureCanvas(): string | null {
  const canvas = document.querySelector('canvas');
  if (!canvas) return null;
  try {
    return canvas.toDataURL('image/jpeg', 0.92);
  } catch {
    return null;
  }
}

/**
 * Signal that the new canvas has rendered its first frames.
 * Waits 2 rAF cycles so the GPU has flushed at least one complete frame.
 */
export function signalReady(callback: () => void): void {
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      callback();
    });
  });
}
