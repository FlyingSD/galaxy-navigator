import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { WebGLErrorBoundary } from './WebGLErrorBoundary';

function ThrowingChild({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) throw new Error('WebGL crash');
  return <div>Rendered OK</div>;
}

describe('WebGLErrorBoundary', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('renders children when no error', () => {
    render(
      <WebGLErrorBoundary>
        <ThrowingChild shouldThrow={false} />
      </WebGLErrorBoundary>,
    );
    expect(screen.getByText('Rendered OK')).toBeInTheDocument();
  });

  it('shows fallback when child throws', () => {
    render(
      <WebGLErrorBoundary>
        <ThrowingChild shouldThrow={true} />
      </WebGLErrorBoundary>,
    );
    expect(screen.getByText('Графичната система не е достъпна')).toBeInTheDocument();
    expect(screen.getByText('Опитай отново')).toBeInTheDocument();
  });

  it('retry button is clickable', () => {
    render(
      <WebGLErrorBoundary>
        <ThrowingChild shouldThrow={true} />
      </WebGLErrorBoundary>,
    );

    const button = screen.getByText('Опитай отново');
    expect(button).toBeInTheDocument();
    expect(() => fireEvent.click(button)).not.toThrow();
  });
});
