import { Component, type ErrorInfo, type ReactNode } from 'react';
import { useAppStore } from '../stores/useAppStore';

interface Props {
  children: ReactNode;
  name: string;
}

interface State {
  hasError: boolean;
}

/**
 * Error boundary for use INSIDE Canvas (R3F).
 * Renders null on error — the crashed component disappears,
 * but the rest of the 3D scene keeps running.
 * Sets store.sceneError so App.tsx can show a DOM overlay.
 */
export class SceneErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`[SceneErrorBoundary:${this.props.name}]`, error, info.componentStack);
    useAppStore.getState().setSceneError(this.props.name);
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}
