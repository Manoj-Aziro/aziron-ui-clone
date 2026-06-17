import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock the heavy @json-render/react library with lightweight stubs so the test
// focuses on JsonRenderer's own logic (resolveSpec + normalization + wiring).
const rendererSpy = vi.fn();
const providerSpy = vi.fn();

vi.mock('@json-render/react', () => ({
  JSONUIProvider: ({ children, registry }) => {
    providerSpy({ registry });
    return <div data-testid="json-ui-provider">{children}</div>;
  },
  Renderer: ({ spec, registry }) => {
    rendererSpy({ spec, registry });
    return (
      <div data-testid="json-renderer-output">{JSON.stringify(spec)}</div>
    );
  },
}));

// Keep the registry/fallback dependencies from pulling in the full supported
// component tree. createRegistryProxy is mocked to a sentinel we can identify.
const { REGISTRY_SENTINEL } = vi.hoisted(() => ({
  REGISTRY_SENTINEL: { __sentinel: 'registry-proxy' },
}));
vi.mock('../utils/createRegistryProxy', () => ({
  createRegistryProxy: vi.fn(() => REGISTRY_SENTINEL),
}));
vi.mock('../components/supported/registry', () => ({
  JSON_RENDERER_COMPONENTS: { text: () => null },
}));
vi.mock('../components/FallbackRenderer', () => ({
  default: () => null,
}));

import JsonRenderer from '../JsonRenderer';

describe('JsonRenderer', () => {
  beforeEach(() => {
    rendererSpy.mockClear();
    providerSpy.mockClear();
  });

  it('returns null when the data cannot be resolved into a spec', () => {
    const { container } = render(<JsonRenderer data={{ foo: 'bar' }} />);
    expect(container).toBeEmptyDOMElement();
    expect(rendererSpy).not.toHaveBeenCalled();
  });

  it('returns null when data has no blocks and is not a valid spec', () => {
    const { container } = render(<JsonRenderer data={{ title: 'hi' }} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders the provider and renderer for a valid spec (root/elements)', () => {
    const data = {
      root: 'root-1',
      elements: {
        'root-1': { type: 'Root', props: { title: 'Hello' }, children: [] },
      },
    };

    render(<JsonRenderer data={data} />);

    expect(screen.getByTestId('json-ui-provider')).toBeInTheDocument();
    expect(screen.getByTestId('json-renderer-output')).toBeInTheDocument();
    expect(rendererSpy).toHaveBeenCalledTimes(1);

    // ensureLowerCaseElementTypes should normalize element types to lowercase.
    const passedSpec = rendererSpy.mock.calls[0][0].spec;
    expect(passedSpec.root).toBe('root-1');
    expect(passedSpec.elements['root-1'].type).toBe('root');
  });

  it('passes the same registry proxy to both provider and renderer', () => {
    const data = {
      root: 'r',
      elements: { r: { type: 'text', props: {}, children: [] } },
    };

    render(<JsonRenderer data={data} />);

    expect(providerSpy.mock.calls[0][0].registry).toBe(REGISTRY_SENTINEL);
    expect(rendererSpy.mock.calls[0][0].registry).toBe(REGISTRY_SENTINEL);
  });

  it('normalizes malformed elements (non-object props / non-array children)', () => {
    const data = {
      root: 'a',
      elements: {
        a: { type: 'CARD', props: 'not-an-object', children: 'not-an-array' },
      },
    };

    render(<JsonRenderer data={data} />);

    const passedSpec = rendererSpy.mock.calls[0][0].spec;
    expect(passedSpec.elements.a.type).toBe('card');
    expect(passedSpec.elements.a.props).toEqual({});
    expect(passedSpec.elements.a.children).toEqual([]);
  });

  it('converts a legacy blocks payload into a renderable spec', () => {
    const data = {
      title: 'My Report',
      blocks: [
        { type: 'text', text: 'Some text' },
        { type: 'section', title: 'Sec', children: [{ type: 'text', text: 'inner' }] },
      ],
    };

    render(<JsonRenderer data={data} />);

    expect(rendererSpy).toHaveBeenCalledTimes(1);
    const passedSpec = rendererSpy.mock.calls[0][0].spec;
    // legacy conversion creates a root element key and elements map.
    expect(typeof passedSpec.root).toBe('string');
    expect(Object.keys(passedSpec.elements).length).toBeGreaterThan(0);
    // root element title comes from data.title
    expect(passedSpec.elements[passedSpec.root].props.title).toBe('My Report');
  });
});
