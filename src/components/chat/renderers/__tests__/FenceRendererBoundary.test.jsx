import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';

import FenceRendererBoundary, {
  FenceRendererBoundary as Named,
  RawFenceFallback,
} from '../FenceRendererBoundary';

describe('RawFenceFallback', () => {
  it('renders the language label and raw code', () => {
    render(<RawFenceFallback language="json" rawCode="{ }" />);
    expect(screen.getByText('json')).toBeInTheDocument();
    expect(screen.getByText('{ }')).toBeInTheDocument();
  });

  it('omits the language label when language is absent', () => {
    const { container } = render(<RawFenceFallback rawCode="plain" />);
    expect(screen.getByText('plain')).toBeInTheDocument();
    // no muted-foreground language div
    expect(container.querySelector('.text-muted-foreground')).toBeFalsy();
  });
});

describe('FenceRendererBoundary', () => {
  const originalError = console.error;
  afterEach(() => {
    console.error = originalError;
  });

  it('default and named export are the same component', () => {
    expect(FenceRendererBoundary).toBe(Named);
  });

  it('renders children when no error is thrown', () => {
    render(
      <FenceRendererBoundary fallback={<span>fallback</span>}>
        <span>happy child</span>
      </FenceRendererBoundary>
    );
    expect(screen.getByText('happy child')).toBeInTheDocument();
    expect(screen.queryByText('fallback')).not.toBeInTheDocument();
  });

  it('renders the fallback when a child throws', () => {
    console.error = vi.fn();
    const Boom = () => {
      throw new Error('boom');
    };
    render(
      <FenceRendererBoundary fallback={<span>safe fallback</span>}>
        <Boom />
      </FenceRendererBoundary>
    );
    expect(screen.getByText('safe fallback')).toBeInTheDocument();
  });
});
