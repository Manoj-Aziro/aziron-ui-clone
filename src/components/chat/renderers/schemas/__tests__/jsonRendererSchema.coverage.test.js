import { describe, it, expect } from 'vitest';
import * as v from 'valibot';
import JsonRendererPayloadSchema, {
  JsonBlockSchema,
  JsonRendererSchema,
  JsonRendererPayloadSchema as NamedPayloadSchema,
} from '../jsonRendererSchema';

describe('jsonRendererSchema exports', () => {
  it('exposes the expected exports', () => {
    expect(JsonBlockSchema).toBeDefined();
    expect(JsonRendererSchema).toBeDefined();
    expect(NamedPayloadSchema).toBeDefined();
    // default export is the union payload schema (same identity as named export)
    expect(JsonRendererPayloadSchema).toBe(NamedPayloadSchema);
  });
});

describe('JsonBlockSchema - block variants', () => {
  it('parses a text block', () => {
    const block = { type: 'text', text: 'hello world' };
    expect(v.parse(JsonBlockSchema, block)).toEqual(block);
  });

  it('rejects a text block missing text', () => {
    const res = v.safeParse(JsonBlockSchema, { type: 'text' });
    expect(res.success).toBe(false);
  });

  it('parses a list block with optional title', () => {
    const block = { type: 'list', title: 'Things', items: ['a', 'b'] };
    expect(v.parse(JsonBlockSchema, block)).toEqual(block);
  });

  it('parses a list block without title (optional omitted)', () => {
    const block = { type: 'list', items: ['only'] };
    expect(v.parse(JsonBlockSchema, block)).toEqual(block);
  });

  it('rejects a list block whose items are not strings', () => {
    const res = v.safeParse(JsonBlockSchema, { type: 'list', items: [1, 2] });
    expect(res.success).toBe(false);
  });

  it('parses a metrics block with numeric and string values and trends', () => {
    const block = {
      type: 'metrics',
      title: 'KPIs',
      metrics: [
        { label: 'Revenue', value: 100, unit: 'USD', trend: 'up' },
        { label: 'Churn', value: '5%', trend: 'down' },
        { label: 'Flat one', value: 0, trend: 'flat' },
      ],
    };
    expect(v.parse(JsonBlockSchema, block)).toEqual(block);
  });

  it('parses a metrics block without optional title/unit/trend', () => {
    const block = {
      type: 'metrics',
      metrics: [{ label: 'Simple', value: 42 }],
    };
    expect(v.parse(JsonBlockSchema, block)).toEqual(block);
  });

  it('rejects a metric with an invalid trend value', () => {
    const res = v.safeParse(JsonBlockSchema, {
      type: 'metrics',
      metrics: [{ label: 'x', value: 1, trend: 'sideways' }],
    });
    expect(res.success).toBe(false);
  });

  it('rejects a metric value that is neither number nor string', () => {
    const res = v.safeParse(JsonBlockSchema, {
      type: 'metrics',
      metrics: [{ label: 'x', value: true }],
    });
    expect(res.success).toBe(false);
  });

  it('rejects unknown keys in a metric (strictObject)', () => {
    const res = v.safeParse(JsonBlockSchema, {
      type: 'metrics',
      metrics: [{ label: 'x', value: 1, extra: 'nope' }],
    });
    expect(res.success).toBe(false);
  });

  it('parses a section block with nested children (lazy recursion)', () => {
    const block = {
      type: 'section',
      title: 'Section',
      children: [
        { type: 'text', text: 'inside' },
        { type: 'list', items: ['x'] },
      ],
    };
    expect(v.parse(JsonBlockSchema, block)).toEqual(block);
  });

  it('parses a card block with nested children', () => {
    const block = {
      type: 'card',
      children: [{ type: 'text', text: 'card text' }],
    };
    expect(v.parse(JsonBlockSchema, block)).toEqual(block);
  });

  it('parses a row block containing column children (deep recursion)', () => {
    const block = {
      type: 'row',
      children: [
        {
          type: 'column',
          children: [
            {
              type: 'section',
              children: [{ type: 'text', text: 'deeply nested' }],
            },
          ],
        },
      ],
    };
    expect(v.parse(JsonBlockSchema, block)).toEqual(block);
  });

  it('parses a column block', () => {
    const block = { type: 'column', children: [] };
    expect(v.parse(JsonBlockSchema, block)).toEqual(block);
  });

  it('rejects nested children with an invalid child block', () => {
    const res = v.safeParse(JsonBlockSchema, {
      type: 'section',
      children: [{ type: 'text' }], // missing text
    });
    expect(res.success).toBe(false);
  });

  it('rejects an unknown block type (variant discriminant)', () => {
    const res = v.safeParse(JsonBlockSchema, { type: 'mystery', text: 'x' });
    expect(res.success).toBe(false);
  });
});

describe('JsonRendererSchema', () => {
  it('parses a full renderer payload with title and blocks', () => {
    const payload = {
      title: 'Report',
      blocks: [
        { type: 'text', text: 'intro' },
        { type: 'metrics', metrics: [{ label: 'L', value: 1 }] },
      ],
    };
    expect(v.parse(JsonRendererSchema, payload)).toEqual(payload);
  });

  it('parses a renderer payload without an optional title', () => {
    const payload = { blocks: [{ type: 'text', text: 'only' }] };
    expect(v.parse(JsonRendererSchema, payload)).toEqual(payload);
  });

  it('rejects a renderer payload missing blocks', () => {
    const res = v.safeParse(JsonRendererSchema, { title: 'no blocks' });
    expect(res.success).toBe(false);
  });

  it('rejects extra keys on the renderer payload (strictObject)', () => {
    const res = v.safeParse(JsonRendererSchema, {
      blocks: [{ type: 'text', text: 'x' }],
      surplus: true,
    });
    expect(res.success).toBe(false);
  });
});

describe('JsonRendererPayloadSchema - union with JsonRenderSpec', () => {
  it('parses a json-render spec where the root element exists', () => {
    const spec = {
      root: 'app',
      elements: {
        app: {
          type: 'div',
          props: { className: 'wrap' },
          children: ['child1'],
        },
        child1: { type: 'span' },
      },
      state: { count: 0 },
    };
    expect(v.parse(JsonRendererPayloadSchema, spec)).toEqual(spec);
  });

  it('parses a spec without optional props/children/state', () => {
    const spec = {
      root: 'app',
      elements: {
        app: { type: 'div' },
      },
    };
    expect(v.parse(JsonRendererPayloadSchema, spec)).toEqual(spec);
  });

  it('fails the check when the root element does not exist', () => {
    const res = v.safeParse(JsonRendererPayloadSchema, {
      root: 'missing',
      elements: {
        present: { type: 'div' },
      },
    });
    expect(res.success).toBe(false);
    const messages = res.issues.map((i) => i.message);
    expect(messages.some((m) => /root element must exist/.test(m))).toBe(true);
  });

  it('rejects a spec with non-string element children', () => {
    const res = v.safeParse(JsonRendererPayloadSchema, {
      root: 'app',
      elements: {
        app: { type: 'div', children: [123] },
      },
    });
    expect(res.success).toBe(false);
  });

  it('still parses the JsonRenderer (blocks) shape via the union', () => {
    const payload = { blocks: [{ type: 'text', text: 'union side' }] };
    expect(v.parse(JsonRendererPayloadSchema, payload)).toEqual(payload);
  });

  it('rejects data matching neither member of the union', () => {
    const res = v.safeParse(JsonRendererPayloadSchema, { totally: 'invalid' });
    expect(res.success).toBe(false);
  });

  it('rejects a spec missing the required elements field', () => {
    const res = v.safeParse(JsonRendererPayloadSchema, { root: 'app' });
    expect(res.success).toBe(false);
  });
});
