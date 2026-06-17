import { describe, it, expect } from 'vitest';
import convertLegacyPayloadToSpec, {
  legacyBlockToElement,
} from '../legacyBlocks';

describe('legacyBlockToElement', () => {
  it('returns null for non-object / falsy input', () => {
    expect(legacyBlockToElement(null)).toBeNull();
    expect(legacyBlockToElement(undefined)).toBeNull();
    expect(legacyBlockToElement('string')).toBeNull();
    expect(legacyBlockToElement(42)).toBeNull();
    expect(legacyBlockToElement(true)).toBeNull();
  });

  it('maps unknown block type to a fallback element with normalized type, props from rest, and children', () => {
    const block = {
      type: 'CustomWidget',
      title: 'My Widget',
      foo: 'bar',
      children: [{ type: 'text', text: 'child' }],
    };
    const el = legacyBlockToElement(block);
    expect(el).toEqual({
      type: 'customwidget',
      props: { title: 'My Widget', foo: 'bar' },
      children: [{ type: 'text', text: 'child' }],
    });
  });

  it('maps unknown block type with non-array children to empty children array', () => {
    const el = legacyBlockToElement({ type: 'Mystery', children: 'not-an-array', x: 1 });
    expect(el.type).toBe('mystery');
    expect(el.props).toEqual({ x: 1 });
    expect(el.children).toEqual([]);
  });

  it('normalizes missing/undefined unknown type via normalizeComponentType -> "fallback"', () => {
    // type is undefined so it is not in the map; falls into unknown branch
    const el = legacyBlockToElement({ type: undefined, foo: 1 });
    expect(el.type).toBe('fallback');
    expect(el.props).toEqual({ foo: 1 });
    expect(el.children).toEqual([]);
  });

  it('handles text block with explicit text', () => {
    const el = legacyBlockToElement({ type: 'text', text: 'Hello' });
    expect(el).toEqual({ type: 'text', props: { text: 'Hello' }, children: [] });
  });

  it('handles text block with missing text -> empty string', () => {
    const el = legacyBlockToElement({ type: 'text' });
    expect(el).toEqual({ type: 'text', props: { text: '' }, children: [] });
  });

  it('handles list block with title and items', () => {
    const el = legacyBlockToElement({
      type: 'list',
      title: 'Todos',
      items: ['a', 'b'],
    });
    expect(el).toEqual({
      type: 'list',
      props: { title: 'Todos', items: ['a', 'b'] },
      children: [],
    });
  });

  it('handles list block with missing title/items -> null title, [] items', () => {
    const el = legacyBlockToElement({ type: 'list', items: 'not-array' });
    expect(el).toEqual({
      type: 'list',
      props: { title: null, items: [] },
      children: [],
    });
  });

  it('handles metrics block with title and metrics', () => {
    const el = legacyBlockToElement({
      type: 'metrics',
      title: 'KPIs',
      metrics: [{ label: 'x', value: 1 }],
    });
    expect(el).toEqual({
      type: 'metrics',
      props: { title: 'KPIs', metrics: [{ label: 'x', value: 1 }] },
      children: [],
    });
  });

  it('handles metrics block with missing title/metrics -> null title, [] metrics', () => {
    const el = legacyBlockToElement({ type: 'metrics', metrics: 5 });
    expect(el).toEqual({
      type: 'metrics',
      props: { title: null, metrics: [] },
      children: [],
    });
  });

  it('handles section block with title and children', () => {
    const child = { type: 'text', text: 'inner' };
    const el = legacyBlockToElement({ type: 'section', title: 'Sec', children: [child] });
    expect(el).toEqual({
      type: 'section',
      props: { title: 'Sec' },
      children: [child],
    });
  });

  it('handles card block with missing title -> null, non-array children -> []', () => {
    const el = legacyBlockToElement({ type: 'card', children: {} });
    expect(el).toEqual({
      type: 'card',
      props: { title: null },
      children: [],
    });
  });

  it('handles row block (default mapped branch) with children', () => {
    const child = { type: 'column' };
    const el = legacyBlockToElement({ type: 'row', children: [child] });
    expect(el).toEqual({
      type: 'row',
      props: {},
      children: [child],
    });
  });

  it('handles column block (default mapped branch) with non-array children -> []', () => {
    const el = legacyBlockToElement({ type: 'column', children: null });
    expect(el).toEqual({
      type: 'column',
      props: {},
      children: [],
    });
  });
});

describe('convertLegacyPayloadToSpec', () => {
  it('returns null when data is missing', () => {
    expect(convertLegacyPayloadToSpec(undefined)).toBeNull();
    expect(convertLegacyPayloadToSpec(null)).toBeNull();
  });

  it('returns null when data.blocks is not an array', () => {
    expect(convertLegacyPayloadToSpec({})).toBeNull();
    expect(convertLegacyPayloadToSpec({ blocks: 'nope' })).toBeNull();
    expect(convertLegacyPayloadToSpec({ blocks: {} })).toBeNull();
  });

  it('builds a spec with a root element pointing at top-level blocks', () => {
    const data = {
      title: 'Report',
      blocks: [
        { type: 'text', text: 'Hi' },
        { type: 'list', title: 'L', items: ['a'] },
      ],
    };
    const spec = convertLegacyPayloadToSpec(data);

    expect(spec).not.toBeNull();
    expect(spec.root).toBe('root-2');
    expect(spec.elements[spec.root]).toEqual({
      type: 'root',
      props: { title: 'Report' },
      children: ['text-0', 'list-1'],
    });

    expect(spec.elements['text-0']).toEqual({
      type: 'text',
      props: { text: 'Hi' },
      children: [],
    });
    expect(spec.elements['list-1']).toEqual({
      type: 'list',
      props: { title: 'L', items: ['a'] },
      children: [],
    });
  });

  it('defaults root title to null when missing', () => {
    const spec = convertLegacyPayloadToSpec({ blocks: [] });
    expect(spec.elements[spec.root]).toEqual({
      type: 'root',
      props: { title: null },
      children: [],
    });
    expect(spec.root).toBe('root-0');
  });

  it('recursively builds nested children with unique keys', () => {
    const data = {
      blocks: [
        {
          type: 'section',
          title: 'Outer',
          children: [
            { type: 'text', text: 'A' },
            {
              type: 'card',
              title: 'Inner',
              children: [{ type: 'text', text: 'B' }],
            },
          ],
        },
      ],
    };
    const spec = convertLegacyPayloadToSpec(data);

    // buildNode assigns its own key BEFORE recursing (pre-order),
    // so section gets the first key, then its descendants.
    const sectionEl = spec.elements['section-0'];
    expect(sectionEl).toBeDefined();
    expect(sectionEl.type).toBe('section');
    expect(sectionEl.props).toEqual({ title: 'Outer' });
    expect(sectionEl.children).toEqual(['text-1', 'card-2']);

    expect(spec.elements['text-1']).toEqual({
      type: 'text',
      props: { text: 'A' },
      children: [],
    });
    expect(spec.elements['card-2']).toEqual({
      type: 'card',
      props: { title: 'Inner' },
      children: ['text-3'],
    });
    expect(spec.elements['text-3']).toEqual({
      type: 'text',
      props: { text: 'B' },
      children: [],
    });

    expect(spec.root).toBe('root-4');
    expect(spec.elements['root-4'].children).toEqual(['section-0']);
  });

  it('filters out blocks that legacyBlockToElement rejects (null/non-object)', () => {
    const data = {
      blocks: [null, { type: 'text', text: 'kept' }, 5],
    };
    const spec = convertLegacyPayloadToSpec(data);
    // only the valid block becomes a child
    expect(spec.elements[spec.root].children).toEqual(['text-0']);
    expect(spec.elements['text-0'].props).toEqual({ text: 'kept' });
  });

  it('does not recurse when element children array is empty', () => {
    const data = { blocks: [{ type: 'section', title: 'Empty', children: [] }] };
    const spec = convertLegacyPayloadToSpec(data);
    expect(spec.elements['section-0']).toEqual({
      type: 'section',
      props: { title: 'Empty' },
      children: [],
    });
  });

  it('normalizes element type when storing in elements map (unknown type)', () => {
    const data = { blocks: [{ type: 'WeirdType', foo: 'bar' }] };
    const spec = convertLegacyPayloadToSpec(data);
    // makeKey uses element.type ('weirdtype' already normalized by legacyBlockToElement)
    const key = spec.elements[spec.root].children[0];
    expect(key).toBe('weirdtype-0');
    expect(spec.elements[key]).toEqual({
      type: 'weirdtype',
      props: { foo: 'bar' },
      children: [],
    });
  });
});
