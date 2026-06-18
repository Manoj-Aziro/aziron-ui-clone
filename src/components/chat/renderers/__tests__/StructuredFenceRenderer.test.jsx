import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const getFenceRenderer = vi.fn();
const tryParseFencePayload = vi.fn();
const validateFencePayload = vi.fn();

vi.mock('../registry/fenceRenderers', () => ({
  getFenceRenderer: (...a) => getFenceRenderer(...a),
}));

vi.mock('../utils/fencePayload', () => ({
  tryParseFencePayload: (...a) => tryParseFencePayload(...a),
  validateFencePayload: (...a) => validateFencePayload(...a),
}));

vi.mock('../FenceRendererBoundary', () => ({
  default: ({ children }) => <div data-testid="boundary">{children}</div>,
  RawFenceFallback: ({ language, rawCode }) => (
    <pre data-testid="raw-fallback" data-language={language}>
      {rawCode}
    </pre>
  ),
}));

import { StructuredFenceRenderer } from '../StructuredFenceRenderer';

const FakeRenderer = ({ data, version }) => (
  <div data-testid="fence-render">
    {JSON.stringify(data)}::{String(version)}
  </div>
);

describe('StructuredFenceRenderer', () => {
  beforeEach(() => {
    getFenceRenderer.mockReset();
    tryParseFencePayload.mockReset();
    validateFencePayload.mockReset();
  });

  it('falls back when no renderer is registered for the type', () => {
    getFenceRenderer.mockReturnValue(null);
    render(
      <StructuredFenceRenderer
        data-fence-type="unknown"
        data-fence-language="sql"
        data-fence-raw="select 1"
      />
    );
    expect(screen.getByTestId('raw-fallback')).toHaveAttribute('data-language', 'sql');
    expect(screen.getByText('select 1')).toBeInTheDocument();
  });

  it('falls back when payload parsing fails', () => {
    getFenceRenderer.mockReturnValue({ component: FakeRenderer });
    tryParseFencePayload.mockReturnValue({ success: false });
    render(
      <StructuredFenceRenderer
        data-fence-type="json-renderer"
        data-fence-payload="{bad"
        data-fence-raw="raw"
      />
    );
    expect(screen.getByTestId('raw-fallback')).toBeInTheDocument();
  });

  it('falls back when validation fails', () => {
    getFenceRenderer.mockReturnValue({ component: FakeRenderer });
    tryParseFencePayload.mockReturnValue({ success: true, data: {} });
    validateFencePayload.mockReturnValue({ success: false });
    render(
      <StructuredFenceRenderer
        data-fence-type="json-renderer"
        data-fence-payload="{}"
        data-fence-raw="raw"
      />
    );
    expect(screen.getByTestId('raw-fallback')).toBeInTheDocument();
  });

  it('renders the matched component inside a boundary on success', () => {
    getFenceRenderer.mockReturnValue({ component: FakeRenderer });
    tryParseFencePayload.mockReturnValue({ success: true, data: { x: 1 } });
    validateFencePayload.mockReturnValue({ success: true, output: { ok: true } });
    render(
      <StructuredFenceRenderer
        data-fence-type="json-renderer"
        data-fence-version="v1"
        data-fence-payload='{"x":1}'
        data-fence-raw="raw"
      />
    );
    expect(screen.getByTestId('boundary')).toBeInTheDocument();
    expect(screen.getByTestId('fence-render')).toHaveTextContent('{"ok":true}::v1');
  });

  it('reads camelCase prop aliases too', () => {
    getFenceRenderer.mockReturnValue(null);
    render(<StructuredFenceRenderer dataFenceType="x" dataFenceRaw="rc" dataFenceLanguage="lng" />);
    expect(screen.getByTestId('raw-fallback')).toHaveAttribute('data-language', 'lng');
  });
});
