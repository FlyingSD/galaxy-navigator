import { useEffect } from 'react';

interface Disposable {
  dispose: () => void;
}

/** Dispose a single GPU resource on unmount */
export function useDispose(resource: Disposable | null) {
  useEffect(() => {
    return () => {
      resource?.dispose();
    };
  }, [resource]);
}

/** Dispose an array of GPU resources on unmount */
export function useDisposeAll(resources: (Disposable | null)[]) {
  useEffect(() => {
    return () => {
      for (const r of resources) {
        r?.dispose();
      }
    };
  }, [resources]);
}
