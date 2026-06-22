import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// Mock the registry so we can deterministically control whether a renderer exists.
vi.mock('../registry/fenceRenderers', () => ({
  getFenceRenderer: vi.fn(),
}));

// Mock the payload utils so we can drive the parse/validate branches independently.
vi.mock('../utils/fencePayload', () => ({
  tryParseFencePayload: vi.fn(),
  validateFencePayload: vi.fn(),
}));

// Use a lightweight, predictable boundary + fallback so we can assert on rendered output.
vi.mock('../FenceRendererBoundary', () => {
  const RawFenceFallback = ({ language, rawCode }) => (
    <div data-testid="raw-fallback" data-language={language || ''}>
      {rawCode}
    </div>
  );
  const FenceRendererBoundary = ({ children, fallback }) => (
    <div data-testid="boundary" data-has-fallback={fallback ? 'yes' : 'no'}>
      {children}
    </div>
  );
  return {
    __esModule: true,
    default: FenceRendererBoundary,
    FenceRendererBoundary,
    RawFenceFallback,
  };
});

import { StructuredFenceRenderer } from '../StructuredFenceRenderer';
import StructuredFenceRendererDefault from '../StructuredFenceRenderer';
import { getFenceRenderer } from '../registry/fenceRenderers';
import { tryParseFencePayload, validateFencePayload } from '../utils/fencePayload';

const RendererComponent = ({ data, version }) => (
  <div data-testid="renderer" data-version={version === null ? 'null' : String(version)}>
    {JSON.stringify(data)}
  </div>
);

afterEach(() => {
  vi.clearAllMocks();
});

describe('StructuredFenceRenderer', () => {
  it('renders raw fallback when no renderer is registered for the type', () => {
    getFenceRenderer.mockReturnValue(null);

    render(
      <StructuredFenceRenderer
        data-fence-type="unknown-type"
        data-fence-language="python"
        data-fence-raw="print('hi')"
      />
    );

    const fallback = screen.getByTestId('raw-fallback');
    expect(fallback).toBeInTheDocument();
    // language prop wins over type for the fallback label.
    expect(fallback).toHaveAttribute('data-language', 'python');
    expect(fallback).toHaveTextContent("print('hi')");
    // The parse/validate steps should not run once the renderer lookup fails.
    expect(tryParseFencePayload).not.toHaveBeenCalled();
    expect(validateFencePayload).not.toHaveBeenCalled();
  });

  it('falls back to the type as language label when language prop is absent', () => {
    getFenceRenderer.mockReturnValue(null);

    render(<StructuredFenceRenderer data-fence-type="json-renderer" />);

    const fallback = screen.getByTestId('raw-fallback');
    // No language -> uses type; no raw -> empty string.
    expect(fallback).toHaveAttribute('data-language', 'json-renderer');
    expect(fallback).toHaveTextContent('');
  });

  it('renders raw fallback when the payload cannot be parsed', () => {
    getFenceRenderer.mockReturnValue({ component: RendererComponent });
    tryParseFencePayload.mockReturnValue({ success: false, data: null });

    render(
      <StructuredFenceRenderer
        data-fence-type="json-renderer"
        data-fence-payload="not-json"
        data-fence-raw="raw text"
      />
    );

    expect(screen.getByTestId('raw-fallback')).toBeInTheDocument();
    expect(screen.queryByTestId('renderer')).not.toBeInTheDocument();
    expect(tryParseFencePayload).toHaveBeenCalledWith('not-json');
    // Validation should not be reached when parsing fails.
    expect(validateFencePayload).not.toHaveBeenCalled();
  });

  it('renders raw fallback when validation fails', () => {
    getFenceRenderer.mockReturnValue({ component: RendererComponent });
    tryParseFencePayload.mockReturnValue({ success: true, data: { foo: 'bar' } });
    validateFencePayload.mockReturnValue({ success: false, output: null });

    render(
      <StructuredFenceRenderer
        data-fence-type="json-renderer"
        data-fence-payload='{"foo":"bar"}'
        data-fence-raw="raw"
      />
    );

    expect(screen.getByTestId('raw-fallback')).toBeInTheDocument();
    expect(screen.queryByTestId('renderer')).not.toBeInTheDocument();
    expect(validateFencePayload).toHaveBeenCalledWith('json-renderer', { foo: 'bar' });
  });

  it('renders the matched renderer inside the boundary on success', () => {
    const validatedOutput = { title: 'ok', items: [1, 2, 3] };
    getFenceRenderer.mockReturnValue({ component: RendererComponent });
    tryParseFencePayload.mockReturnValue({ success: true, data: { raw: true } });
    validateFencePayload.mockReturnValue({ success: true, output: validatedOutput });

    render(
      <StructuredFenceRenderer
        data-fence-type="json-renderer"
        data-fence-version="2"
        data-fence-payload='{"raw":true}'
        data-fence-raw="raw"
      />
    );

    expect(screen.getByTestId('boundary')).toHaveAttribute('data-has-fallback', 'yes');
    const renderer = screen.getByTestId('renderer');
    expect(renderer).toHaveTextContent(JSON.stringify(validatedOutput));
    expect(renderer).toHaveAttribute('data-version', '2');
    expect(screen.queryByTestId('raw-fallback')).not.toBeInTheDocument();
  });

  it('passes version=null to the renderer when no version prop is provided', () => {
    getFenceRenderer.mockReturnValue({ component: RendererComponent });
    tryParseFencePayload.mockReturnValue({ success: true, data: {} });
    validateFencePayload.mockReturnValue({ success: true, output: { a: 1 } });

    render(<StructuredFenceRenderer data-fence-type="json-renderer" data-fence-payload="{}" />);

    expect(screen.getByTestId('renderer')).toHaveAttribute('data-version', 'null');
  });

  it('reads camelCase data props as a fallback for kebab-case keys', () => {
    const validatedOutput = { camel: true };
    getFenceRenderer.mockReturnValue({ component: RendererComponent });
    tryParseFencePayload.mockReturnValue({ success: true, data: { raw: true } });
    validateFencePayload.mockReturnValue({ success: true, output: validatedOutput });

    // Provide only camelCase keys to exercise the readDataProp fallback branch.
    render(
      <StructuredFenceRenderer
        dataFenceType="json-renderer"
        dataFenceVersion="9"
        dataFencePayload='{"raw":true}'
        dataFenceRaw="raw"
      />
    );

    expect(getFenceRenderer).toHaveBeenCalledWith('json-renderer');
    expect(tryParseFencePayload).toHaveBeenCalledWith('{"raw":true}');
    const renderer = screen.getByTestId('renderer');
    expect(renderer).toHaveTextContent(JSON.stringify(validatedOutput));
    expect(renderer).toHaveAttribute('data-version', '9');
  });

  it('exposes the same component as the default export', () => {
    expect(StructuredFenceRendererDefault).toBe(StructuredFenceRenderer);
  });
});
