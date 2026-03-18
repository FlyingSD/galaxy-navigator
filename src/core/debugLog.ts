// --- Debug event log (module-level ring buffer) ---
// Used by DebugOverlay to show flight timeline from screenshots.

interface LogEntry {
  time: number; // seconds since page load
  event: string;
}

const MAX_LOG = 12;
export const eventLog: LogEntry[] = [];
const startTime = performance.now();

/** Push a debug event — call from CameraController, store actions, etc. */
export function debugLog(event: string): void {
  const t = (performance.now() - startTime) / 1000;
  console.log(`[flight ${t.toFixed(2)}s] ${event}`);
  eventLog.push({ time: t, event });
  if (eventLog.length > MAX_LOG) eventLog.shift();
}
