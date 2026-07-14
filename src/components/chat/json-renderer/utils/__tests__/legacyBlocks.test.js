import { describe, expect, it } from 'vitest';

import convertLegacyPayloadToSpec, {
  legacyBlockToElement,
  convertLegacyPayloadToSpec as namedConvert,
} from '../legacyBlocks';

describe('legacyBlockToElement', () => {
  it('returns null for non-object input', () => {
    expect(legacyBlockToElement(null)).toBeNull();
    expect(legacyBlockToElement('text')).toBeNull();
    expect(legacyBlockToElement(42)).toBeNull();
  });

  it('maps a text block', () => {
    expect(legacyBlockToElement({ type: 'text', text: 'hi' })).toEqual({
      type: 'text',
      props: { text: 'hi' },
      children: [],
    });
    expect(legacyBlockToElement({ type: 'text' }).props.text).toBe('');
  });

  it('maps a list block', () => {
    const el = legacyBlockToElement({ type: 'list', title: 'L', items: ['a', 'b'] });
    expect(el.type).toBe('list');
    expect(el.props.items).toEqual(['a', 'b']);
    expect(el.props.title).toBe('L');

    const noItems = legacyBlockToElement({ type: 'list' });
    expect(noItems.props.items).toEqual([]);
    expect(noItems.props.title).toBeNull();
  });

  it('maps a metrics block', () => {
    const el = legacyBlockToElement({ type: 'metrics', metrics: [{ label: 'x', value: 1 }] });
    expect(el.type).toBe('metrics');
    expect(el.props.metrics).toHaveLength(1);

    const empty = legacyBlockToElement({ type: 'metrics' });
    expect(empty.props.metrics).toEqual([]);
  });

  it('maps section and card blocks with children', () => {
    const section = legacyBlockToElement({
      type: 'section',
      title: 'S',
      children: [{ type: 'text' }],
    });
    expect(section.type).toBe('section');
    expect(section.children).toHaveLength(1);

    const card = legacyBlockToElement({ type: 'card', title: 'C' });
    expect(card.type).toBe('card');
    expect(card.children).toEqual([]);
  });

  it('maps row and column blocks (no special props)', () => {
    const row = legacyBlockToElement({ type: 'row', children: [{ type: 'text' }] });
    expect(row.type).toBe('row');
    expect(row.props).toEqual({});
    expect(row.children).toHaveLength(1);

    const col = legacyBlockToElement({ type: 'column' });
    expect(col.type).toBe('column');
    expect(col.children).toEqual([]);
  });

  it('falls back to normalized type for unknown block types', () => {
    const el = legacyBlockToElement({ type: 'Custom', foo: 'bar', children: [{ type: 'text' }] });
    expect(el.props).toEqual({ foo: 'bar' });
    expect(el.children).toHaveLength(1);
    expect(typeof el.type).toBe('string');
  });
});

describe('convertLegacyPayloadToSpec', () => {
  it('returns null when blocks is not an array', () => {
    expect(convertLegacyPayloadToSpec(null)).toBeNull();
    expect(convertLegacyPayloadToSpec({})).toBeNull();
    expect(convertLegacyPayloadToSpec({ blocks: 'nope' })).toBeNull();
  });

  it('builds a spec from a flat list of blocks', () => {
    const spec = convertLegacyPayloadToSpec({
      title: 'Report',
      blocks: [
        { type: 'text', text: 'Hello' },
        { type: 'list', items: ['a'] },
      ],
    });

    expect(spec.root).toBeTruthy();
    const root = spec.elements[spec.root];
    expect(root.type).toBe('root');
    expect(root.props.title).toBe('Report');
    expect(root.children).toHaveLength(2);
  });

  it('builds nested children recursively', () => {
    const spec = convertLegacyPayloadToSpec({
      blocks: [{ type: 'section', title: 'S', children: [{ type: 'text', text: 'inner' }] }],
    });

    const root = spec.elements[spec.root];
    expect(root.props.title).toBeNull();
    const sectionKey = root.children[0];
    expect(spec.elements[sectionKey].children).toHaveLength(1);
  });

  it('filters out null blocks', () => {
    const spec = convertLegacyPayloadToSpec({
      blocks: [null, { type: 'text', text: 'ok' }],
    });
    expect(spec.elements[spec.root].children).toHaveLength(1);
  });

  it('exposes named and default exports as the same function', () => {
    expect(namedConvert).toBe(convertLegacyPayloadToSpec);
  });
});
