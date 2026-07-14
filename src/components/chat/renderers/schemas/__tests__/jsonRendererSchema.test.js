import { describe, expect, it } from 'vitest';
import * as v from 'valibot';

import JsonRendererPayloadSchema, {
  JsonRendererPayloadSchema as Named,
  JsonBlockSchema,
  JsonRendererSchema,
} from '../jsonRendererSchema';

const parse = (schema, value) => v.safeParse(schema, value);

describe('jsonRendererSchema', () => {
  it('default and named exports are the same schema', () => {
    expect(JsonRendererPayloadSchema).toBe(Named);
  });

  // -- JsonBlockSchema variants ------------------------------------------------

  it.each([
    ['text', { type: 'text', text: 'hi' }],
    ['list', { type: 'list', title: 'L', items: ['a', 'b'] }],
    ['list without title', { type: 'list', items: [] }],
    ['metrics', { type: 'metrics', metrics: [{ label: 'X', value: 1, unit: 'ms', trend: 'up' }] }],
    ['metrics with string value', { type: 'metrics', metrics: [{ label: 'X', value: 'high' }] }],
    ['section', { type: 'section', title: 'S', children: [{ type: 'text', text: 'c' }] }],
    ['card', { type: 'card', children: [] }],
    ['row', { type: 'row', children: [{ type: 'text', text: 'rc' }] }],
    ['column', { type: 'column', children: [] }],
    [
      'nested section/card/row/column',
      {
        type: 'section',
        children: [
          {
            type: 'card',
            children: [
              {
                type: 'row',
                children: [{ type: 'column', children: [{ type: 'text', text: 'deep' }] }],
              },
            ],
          },
        ],
      },
    ],
  ])('JsonBlockSchema accepts a valid %s block', (_name, block) => {
    expect(parse(JsonBlockSchema, block).success).toBe(true);
  });

  it.each([
    ['unknown type', { type: 'mystery' }],
    ['text missing text', { type: 'text' }],
    [
      'metric bad trend',
      { type: 'metrics', metrics: [{ label: 'X', value: 1, trend: 'sideways' }] },
    ],
    ['list non-array items', { type: 'list', items: 'nope' }],
    ['extra key (strict)', { type: 'text', text: 'a', extra: 1 }],
  ])('JsonBlockSchema rejects invalid %s', (_name, block) => {
    expect(parse(JsonBlockSchema, block).success).toBe(false);
  });

  // -- JsonRendererSchema (legacy blocks payload) ------------------------------

  it('JsonRendererSchema accepts a blocks payload', () => {
    const res = parse(JsonRendererSchema, {
      title: 'Report',
      blocks: [{ type: 'text', text: 'hello' }],
    });
    expect(res.success).toBe(true);
  });

  it('JsonRendererSchema accepts a blocks payload without a title', () => {
    expect(parse(JsonRendererSchema, { blocks: [] }).success).toBe(true);
  });

  it('JsonRendererSchema rejects payloads missing blocks', () => {
    expect(parse(JsonRendererSchema, { title: 'x' }).success).toBe(false);
  });

  // -- JsonRendererPayloadSchema union (legacy OR spec) ------------------------

  it('payload union accepts the legacy blocks shape', () => {
    expect(
      parse(JsonRendererPayloadSchema, { blocks: [{ type: 'text', text: 't' }] }).success
    ).toBe(true);
  });

  it('payload union accepts a valid render spec', () => {
    const res = parse(JsonRendererPayloadSchema, {
      root: 'r',
      elements: {
        r: { type: 'root', props: { title: 'T' }, children: ['t'] },
        t: { type: 'text', props: { text: 'hi' }, children: ['Hello'] },
      },
      state: { open: true },
    });
    expect(res.success).toBe(true);
  });

  it('payload union accepts a minimal spec (no props/state/children)', () => {
    const res = parse(JsonRendererPayloadSchema, {
      root: 'r',
      elements: { r: { type: 'root' } },
    });
    expect(res.success).toBe(true);
  });

  it('payload union rejects a spec whose root element is missing (check fails)', () => {
    const res = parse(JsonRendererPayloadSchema, {
      root: 'missing',
      elements: { other: { type: 'text' } },
    });
    expect(res.success).toBe(false);
  });

  it('payload union rejects a totally unrelated object', () => {
    expect(parse(JsonRendererPayloadSchema, { foo: 'bar' }).success).toBe(false);
  });
});
