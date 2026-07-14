import { describe, expect, it, vi } from 'vitest';

// json-renderer chain pulls in recharts + ChatImage; stub them so import is cheap.
vi.mock('recharts', () => {
  const P = () => null;
  return {
    ResponsiveContainer: P,
    LineChart: P,
    BarChart: P,
    AreaChart: P,
    PieChart: P,
    ScatterChart: P,
    RadarChart: P,
    ComposedChart: P,
    Line: P,
    Bar: P,
    Area: P,
    Pie: P,
    Scatter: P,
    Radar: P,
    Cell: P,
    CartesianGrid: P,
    PolarGrid: P,
    PolarAngleAxis: P,
    PolarRadiusAxis: P,
    XAxis: P,
    YAxis: P,
    ZAxis: P,
    Tooltip: P,
    Legend: P,
  };
});
vi.mock('../../../generated-image/ChatImage', () => ({ ChatImage: () => null }));

import rehypeStructuredFenceRenderer, {
  rehypeStructuredFenceRenderer as namedPlugin,
  transformFenceCodeBlock,
} from '../rehypeStructuredFenceRenderer';

const createPreCodeNode = (language, code) => ({
  type: 'element',
  tagName: 'pre',
  properties: {},
  children: [
    {
      type: 'element',
      tagName: 'code',
      properties: {
        className: [`language-${language}`],
      },
      children: [
        {
          type: 'text',
          value: code,
        },
      ],
    },
  ],
});

describe('transformFenceCodeBlock', () => {
  it('keeps fallback behavior for unsupported legacy structured fences', () => {
    const node = createPreCodeNode(
      'metric_group:v1',
      JSON.stringify({
        title: 'Runtime',
        metrics: [{ label: 'Latency', value: 120, unit: 'ms' }],
      })
    );

    expect(transformFenceCodeBlock(node)).toBeNull();
  });

  it('keeps fallback behavior for invalid json payload', () => {
    const node = createPreCodeNode('chartjs', '{"type":"line",');

    expect(transformFenceCodeBlock(node)).toBeNull();
  });

  it('keeps fallback behavior for unsupported chart types', () => {
    const node = createPreCodeNode(
      'chartjs',
      JSON.stringify({
        type: 'radar',
        data: {
          labels: ['A', 'B'],
          datasets: [{ label: 'Model', data: [90, 80] }],
        },
      })
    );

    expect(transformFenceCodeBlock(node)).toBeNull();
  });

  it('transforms supported json-renderer spec syntax', () => {
    const node = createPreCodeNode(
      'json-renderer',
      JSON.stringify({
        root: 'root-1',
        elements: {
          'root-1': {
            type: 'root',
            props: { title: 'Summary' },
            children: ['text-1'],
          },
          'text-1': {
            type: 'text',
            props: { text: 'Hello' },
          },
        },
      })
    );

    const transformed = transformFenceCodeBlock(node);

    expect(transformed).toBeTruthy();
    expect(transformed.tagName).toBe('fence-renderer');
    expect(transformed.properties['data-fence-type']).toBe('json-renderer');
  });

  it('transforms json-renderer spec types that rely on renderer fallback components', () => {
    const node = createPreCodeNode(
      'json-renderer',
      JSON.stringify({
        root: 'root-1',
        elements: {
          'root-1': {
            type: 'root',
            props: {},
            children: ['x-1'],
          },
          'x-1': {
            type: 'unknown_component',
            props: {},
          },
        },
      })
    );

    const transformed = transformFenceCodeBlock(node);

    expect(transformed).toBeTruthy();
    expect(transformed.tagName).toBe('fence-renderer');
    expect(transformed.properties['data-fence-type']).toBe('json-renderer');
  });

  it('keeps fallback behavior for unknown fence languages', () => {
    const node = createPreCodeNode('sql', 'select * from users;');

    expect(transformFenceCodeBlock(node)).toBeNull();
  });

  it('returns null when node is not a pre element', () => {
    expect(transformFenceCodeBlock(null)).toBeNull();
    expect(transformFenceCodeBlock({ type: 'element', tagName: 'div' })).toBeNull();
    expect(transformFenceCodeBlock({ type: 'text', value: 'hi' })).toBeNull();
  });

  it('returns null when the first child is not a code element', () => {
    expect(
      transformFenceCodeBlock({
        type: 'element',
        tagName: 'pre',
        children: [{ type: 'text', value: 'plain' }],
      })
    ).toBeNull();
    // non-array children
    expect(transformFenceCodeBlock({ type: 'element', tagName: 'pre', children: null })).toBeNull();
  });

  it('returns null when no language class is present', () => {
    expect(
      transformFenceCodeBlock({
        type: 'element',
        tagName: 'pre',
        children: [
          {
            type: 'element',
            tagName: 'code',
            properties: {},
            children: [{ type: 'text', value: '{}' }],
          },
        ],
      })
    ).toBeNull();
  });

  it('resolves the language from a space-delimited className string', () => {
    const node = {
      type: 'element',
      tagName: 'pre',
      children: [
        {
          type: 'element',
          tagName: 'code',
          properties: { className: 'hljs language-json-renderer extra' },
          children: [
            {
              type: 'text',
              value: JSON.stringify({
                root: 'r',
                elements: { r: { type: 'root', props: {}, children: [] } },
              }),
            },
          ],
        },
      ],
    };
    const transformed = transformFenceCodeBlock(node);
    expect(transformed).toBeTruthy();
    expect(transformed.properties['data-fence-type']).toBe('json-renderer');
  });
});

describe('rehypeStructuredFenceRenderer plugin', () => {
  it('default and named export are the same factory', () => {
    expect(rehypeStructuredFenceRenderer).toBe(namedPlugin);
  });

  it('replaces a matching pre node in the tree in place', () => {
    const preNode = createPreCodeNode(
      'json-renderer',
      JSON.stringify({
        root: 'r',
        elements: { r: { type: 'root', props: {}, children: [] } },
      })
    );
    const tree = {
      type: 'root',
      children: [{ type: 'element', tagName: 'p', children: [preNode] }],
    };

    const run = rehypeStructuredFenceRenderer();
    run(tree);

    const replaced = tree.children[0].children[0];
    expect(replaced.tagName).toBe('fence-renderer');
  });

  it('leaves non-matching nodes untouched and handles leaf nodes', () => {
    const tree = {
      type: 'root',
      children: [
        { type: 'text', value: 'plain' },
        { type: 'element', tagName: 'p', children: [{ type: 'text', value: 'hi' }] },
        null,
      ],
    };
    const run = rehypeStructuredFenceRenderer();
    expect(() => run(tree)).not.toThrow();
    expect(tree.children[1].children[0].value).toBe('hi');
  });
});
