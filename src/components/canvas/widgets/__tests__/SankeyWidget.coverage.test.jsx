import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import SankeyWidget from '../SankeyWidget';

const validRows = [
  { source: 'A', target: 'B', value: 10 },
  { source: 'B', target: 'C', value: 5 },
  { source: 'A', target: 'C', value: 3 },
];

describe('SankeyWidget - empty / invalid data', () => {
  it('renders "No data" when rows is null and widget has no data', () => {
    render(<SankeyWidget widget={{}} rows={null} />);
    expect(screen.getByText('No data')).toBeInTheDocument();
  });

  it('renders "No data" when data array is empty', () => {
    render(<SankeyWidget widget={{ data: [] }} rows={undefined} />);
    expect(screen.getByText('No data')).toBeInTheDocument();
  });

  it('renders "No data" when rows is not an array (object) and no widget data', () => {
    render(<SankeyWidget widget={{}} rows={{ not: 'array' }} />);
    expect(screen.getByText('No data')).toBeInTheDocument();
  });

  it('renders "No data" when all rows are filtered out (no valid links)', () => {
    const rows = [
      null, // falsy row -> continue
      { source: null, target: 'B', value: 4 }, // null source -> continue
      { source: 'A', target: null, value: 4 }, // null target -> continue
      { source: 'X', target: 'X', value: 4 }, // same source/target -> continue
      { source: 'A', target: 'B', value: 'NaN' }, // non-finite value -> continue
      { source: 'A', target: 'B', value: 0 }, // value <= 0 -> continue
      { source: 'A', target: 'B', value: -5 }, // negative value -> continue
    ];
    render(<SankeyWidget widget={{}} rows={rows} />);
    expect(screen.getByText('No data')).toBeInTheDocument();
  });
});

describe('SankeyWidget - valid rendering', () => {
  it('renders an SVG with links, nodes and labels from rows', () => {
    const { container } = render(<SankeyWidget widget={{}} rows={validRows} />);

    const svg = container.querySelector('svg[role="img"]');
    expect(svg).toBeInTheDocument();

    // One path per link
    const paths = container.querySelectorAll('path');
    expect(paths.length).toBe(validRows.length);

    // Node rects rendered (A, B, C => 3 nodes)
    const rects = container.querySelectorAll('rect');
    expect(rects.length).toBe(3);

    // Node labels rendered as text
    const labels = Array.from(container.querySelectorAll('text')).map((t) => t.textContent);
    expect(labels).toEqual(expect.arrayContaining(['A', 'B', 'C']));

    // Link titles include the arrow + value format
    const titles = Array.from(container.querySelectorAll('title')).map((t) => t.textContent);
    expect(titles.some((tx) => /→/.test(tx))).toBe(true);
  });

  it('uses custom sourceKey/targetKey/valueKey from widget.config', () => {
    const widget = {
      config: { sourceKey: 'from', targetKey: 'to', valueKey: 'amount' },
    };
    const rows = [
      { from: 'Alpha', to: 'Beta', amount: 7 },
      { from: 'Beta', to: 'Gamma', amount: 2 },
    ];
    const { container } = render(<SankeyWidget widget={widget} rows={rows} />);

    expect(container.querySelector('svg[role="img"]')).toBeInTheDocument();
    const labels = Array.from(container.querySelectorAll('text')).map((t) => t.textContent);
    expect(labels).toEqual(expect.arrayContaining(['Alpha', 'Beta', 'Gamma']));
    // Two links
    expect(container.querySelectorAll('path').length).toBe(2);
  });

  it('falls back to widget.data when rows is not provided', () => {
    const widget = { data: validRows };
    const { container } = render(<SankeyWidget widget={widget} />);

    expect(container.querySelector('svg[role="img"]')).toBeInTheDocument();
    expect(container.querySelectorAll('rect').length).toBe(3);
  });

  it('coerces non-string node names via String()', () => {
    const rows = [
      { source: 1, target: 2, value: 4 },
      { source: 2, target: 3, value: 4 },
    ];
    const { container } = render(<SankeyWidget widget={{}} rows={rows} />);
    const labels = Array.from(container.querySelectorAll('text')).map((t) => t.textContent);
    expect(labels).toEqual(expect.arrayContaining(['1', '2', '3']));
  });

  it('cycles through the color palette for more than 6 nodes', () => {
    // 7 distinct nodes forces palette index wrap (i % PALETTE.length)
    const rows = [
      { source: 'n0', target: 'n1', value: 1 },
      { source: 'n1', target: 'n2', value: 1 },
      { source: 'n2', target: 'n3', value: 1 },
      { source: 'n3', target: 'n4', value: 1 },
      { source: 'n4', target: 'n5', value: 1 },
      { source: 'n5', target: 'n6', value: 1 },
    ];
    const { container } = render(<SankeyWidget widget={{}} rows={rows} />);
    const rects = container.querySelectorAll('rect');
    expect(rects.length).toBe(7);
    // First and seventh node should share the same palette color (index 0 vs 6 % 6)
    expect(rects[0].getAttribute('fill')).toBe(rects[6].getAttribute('fill'));
  });
});

describe('SankeyWidget - defensive branches (mocked d3-sankey)', () => {
  afterEach(() => {
    vi.resetModules();
    vi.doUnmock('d3-sankey');
  });

  it('renders "No data" when sankey layout throws', async () => {
    vi.resetModules();
    vi.doMock('d3-sankey', () => {
      const throwingSankey = () => {
        const builder = () => {
          throw new Error('layout failure');
        };
        builder.nodeWidth = () => builder;
        builder.nodePadding = () => builder;
        builder.extent = () => builder;
        return builder;
      };
      return {
        sankey: throwingSankey,
        sankeyLinkHorizontal: () => () => 'M0,0',
      };
    });

    const { default: MockedSankeyWidget } = await import('../SankeyWidget');
    render(<MockedSankeyWidget widget={{}} rows={validRows} />);
    expect(screen.getByText('No data')).toBeInTheDocument();
  });

  it('renders "No data" when sankey layout returns a falsy/incomplete result', async () => {
    vi.resetModules();
    vi.doMock('d3-sankey', () => {
      const fakeSankey = () => {
        const builder = () => null; // no nodes/links
        builder.nodeWidth = () => builder;
        builder.nodePadding = () => builder;
        builder.extent = () => builder;
        return builder;
      };
      return {
        sankey: fakeSankey,
        sankeyLinkHorizontal: () => () => 'M0,0',
      };
    });

    const { default: MockedSankeyWidget } = await import('../SankeyWidget');
    render(<MockedSankeyWidget widget={{}} rows={validRows} />);
    expect(screen.getByText('No data')).toBeInTheDocument();
  });
});
