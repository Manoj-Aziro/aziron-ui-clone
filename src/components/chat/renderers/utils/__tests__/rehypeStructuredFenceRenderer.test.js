import { describe, expect, it } from 'vitest';

import { transformFenceCodeBlock } from '../rehypeStructuredFenceRenderer';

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
});
