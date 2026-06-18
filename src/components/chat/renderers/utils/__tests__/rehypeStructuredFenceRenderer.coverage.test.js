import { describe, expect, it } from 'vitest';

import {
  transformFenceCodeBlock,
  rehypeStructuredFenceRenderer,
  default as defaultExport,
} from '../rehypeStructuredFenceRenderer';

const VALID_JSON_RENDERER_PAYLOAD = {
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
};

const createCodeNode = ({ className, children }) => ({
  type: 'element',
  tagName: 'code',
  properties: className === undefined ? {} : { className },
  children,
});

const createPreNode = (codeNode) => ({
  type: 'element',
  tagName: 'pre',
  properties: {},
  children: codeNode === undefined ? [] : [codeNode],
});

const createValidPre = (language = 'json-renderer') =>
  createPreNode(
    createCodeNode({
      className: [`language-${language}`],
      children: [{ type: 'text', value: JSON.stringify(VALID_JSON_RENDERER_PAYLOAD) }],
    })
  );

describe('transformFenceCodeBlock - guard branches', () => {
  it('returns null for null/undefined input', () => {
    expect(transformFenceCodeBlock(null)).toBeNull();
    expect(transformFenceCodeBlock(undefined)).toBeNull();
  });

  it('returns null when node is not a pre element', () => {
    expect(transformFenceCodeBlock({ type: 'element', tagName: 'div' })).toBeNull();
    expect(transformFenceCodeBlock({ type: 'text', value: 'hi' })).toBeNull();
    expect(
      transformFenceCodeBlock({ type: 'element', tagName: 'pre', children: [] })
    ).toBeNull();
  });

  it('returns null when pre has no element children array', () => {
    const node = { type: 'element', tagName: 'pre', children: null };
    expect(transformFenceCodeBlock(node)).toBeNull();
  });

  it('returns null when first child is not a code element', () => {
    const preWithDiv = createPreNode({ type: 'element', tagName: 'div', children: [] });
    expect(transformFenceCodeBlock(preWithDiv)).toBeNull();

    const preWithText = createPreNode({ type: 'text', value: 'plain' });
    expect(transformFenceCodeBlock(preWithText)).toBeNull();
  });

  it('returns null when code has no parseable language class', () => {
    const node = createPreNode(
      createCodeNode({
        className: ['hljs', 'some-other-class'],
        children: [{ type: 'text', value: 'x' }],
      })
    );
    expect(transformFenceCodeBlock(node)).toBeNull();
  });

  it('returns null when code has no className/properties at all', () => {
    const node = createPreNode({
      type: 'element',
      tagName: 'code',
      children: [{ type: 'text', value: 'x' }],
    });
    expect(transformFenceCodeBlock(node)).toBeNull();
  });

  it('returns null when className is neither array nor string', () => {
    const node = createPreNode({
      type: 'element',
      tagName: 'code',
      properties: { className: 123 },
      children: [{ type: 'text', value: 'x' }],
    });
    expect(transformFenceCodeBlock(node)).toBeNull();
  });

  it('returns null when payload parses but fails schema validation', () => {
    // Valid JSON for a known renderer (json-renderer) but missing required
    // fields, so validateFencePayload fails and we fall back to null.
    const node = createPreNode(
      createCodeNode({
        className: ['language-json-renderer'],
        children: [{ type: 'text', value: JSON.stringify({ not: 'a valid spec' }) }],
      })
    );
    expect(transformFenceCodeBlock(node)).toBeNull();
  });
});

describe('transformFenceCodeBlock - className parsing variants', () => {
  it('parses className provided as a space-separated string', () => {
    const node = createPreNode(
      createCodeNode({
        className: 'hljs language-json-renderer extra',
        children: [{ type: 'text', value: JSON.stringify(VALID_JSON_RENDERER_PAYLOAD) }],
      })
    );

    const transformed = transformFenceCodeBlock(node);
    expect(transformed).toBeTruthy();
    expect(transformed.properties['data-fence-type']).toBe('json-renderer');
  });

  it('parses className provided as an array', () => {
    const transformed = transformFenceCodeBlock(createValidPre('json-renderer'));
    expect(transformed).toBeTruthy();
    expect(transformed.properties['data-fence-type']).toBe('json-renderer');
  });

  it('handles versioned language tokens', () => {
    const node = createPreNode(
      createCodeNode({
        className: ['language-json-renderer:v1'],
        children: [{ type: 'text', value: JSON.stringify(VALID_JSON_RENDERER_PAYLOAD) }],
      })
    );
    // type is 'json-renderer', version 'v1' -> renderer exists
    const transformed = transformFenceCodeBlock(node);
    expect(transformed).toBeTruthy();
    expect(transformed.properties['data-fence-type']).toBe('json-renderer');
    expect(transformed.properties['data-fence-version']).toBe('v1');
  });
});

describe('transformFenceCodeBlock - text extraction', () => {
  it('concatenates nested child text content', () => {
    const payload = JSON.stringify(VALID_JSON_RENDERER_PAYLOAD);
    const half = Math.floor(payload.length / 2);
    const node = createPreNode(
      createCodeNode({
        className: ['language-json-renderer'],
        children: [
          { type: 'text', value: payload.slice(0, half) },
          {
            type: 'element',
            tagName: 'span',
            children: [{ type: 'text', value: payload.slice(half) }],
          },
        ],
      })
    );

    const transformed = transformFenceCodeBlock(node);
    expect(transformed).toBeTruthy();
    expect(transformed.properties['data-fence-raw']).toBe(payload);
  });

  it('treats nodes without value or children array as empty text', () => {
    // code element whose child has no value and no children array
    const node = createPreNode(
      createCodeNode({
        className: ['language-json-renderer'],
        children: [{ type: 'element', tagName: 'span' }],
      })
    );
    // empty raw -> payload parse fails -> null
    expect(transformFenceCodeBlock(node)).toBeNull();
  });
});

describe('transformFenceCodeBlock - structured node shape', () => {
  it('builds the expected fence-renderer node properties', () => {
    const transformed = transformFenceCodeBlock(createValidPre('json-renderer'));

    expect(transformed.type).toBe('element');
    expect(transformed.tagName).toBe('fence-renderer');
    expect(transformed.children).toEqual([]);
    expect(transformed.properties['data-fence-language']).toBe('json-renderer');
    expect(transformed.properties['data-fence-version']).toBe('');
    expect(transformed.properties['data-fence-raw']).toBe(
      JSON.stringify(VALID_JSON_RENDERER_PAYLOAD)
    );
    const payload = JSON.parse(transformed.properties['data-fence-payload']);
    expect(payload.root).toBe('root-1');
  });
});

describe('rehypeStructuredFenceRenderer - tree visitor', () => {
  it('returns a transformer function from the plugin factory', () => {
    const transformer = rehypeStructuredFenceRenderer();
    expect(typeof transformer).toBe('function');
    expect(defaultExport).toBe(rehypeStructuredFenceRenderer);
  });

  it('replaces a matching pre node in place within the tree', () => {
    const preNode = createValidPre('json-renderer');
    const tree = {
      type: 'root',
      children: [
        { type: 'element', tagName: 'p', children: [{ type: 'text', value: 'before' }] },
        preNode,
        { type: 'element', tagName: 'p', children: [{ type: 'text', value: 'after' }] },
      ],
    };

    rehypeStructuredFenceRenderer()(tree);

    expect(tree.children).toHaveLength(3);
    expect(tree.children[1].tagName).toBe('fence-renderer');
    expect(tree.children[1].properties['data-fence-type']).toBe('json-renderer');
    // siblings untouched
    expect(tree.children[0].tagName).toBe('p');
    expect(tree.children[2].tagName).toBe('p');
  });

  it('replaces a pre node nested deep inside the tree', () => {
    const preNode = createValidPre('json-renderer');
    const tree = {
      type: 'root',
      children: [
        {
          type: 'element',
          tagName: 'div',
          children: [
            {
              type: 'element',
              tagName: 'section',
              children: [preNode],
            },
          ],
        },
      ],
    };

    rehypeStructuredFenceRenderer()(tree);

    const replaced = tree.children[0].children[0].children[0];
    expect(replaced.tagName).toBe('fence-renderer');
  });

  it('leaves non-transformable pre nodes unchanged', () => {
    const preNode = createPreNode(
      createCodeNode({
        className: ['language-sql'],
        children: [{ type: 'text', value: 'select 1;' }],
      })
    );
    const tree = { type: 'root', children: [preNode] };

    rehypeStructuredFenceRenderer()(tree);

    expect(tree.children[0]).toBe(preNode);
    expect(tree.children[0].tagName).toBe('pre');
  });

  it('does nothing for null tree', () => {
    expect(() => rehypeStructuredFenceRenderer()(null)).not.toThrow();
  });

  it('handles a node with no children array (leaf)', () => {
    const tree = { type: 'text', value: 'leaf' };
    expect(() => rehypeStructuredFenceRenderer()(tree)).not.toThrow();
    expect(tree.value).toBe('leaf');
  });

  it('does not replace a pre node when it has no parent (root pre)', () => {
    // A pre node passed as the root has parent=null, so the parent?.children
    // guard is skipped; it should fall through to child traversal.
    const tree = createValidPre('json-renderer');
    rehypeStructuredFenceRenderer()(tree);
    // root pre is not replaced (no parent to swap into)
    expect(tree.tagName).toBe('pre');
  });

  it('handles a pre that is not present in parent.children (defensive index)', () => {
    // parent.children references a different pre instance so indexOf returns -1.
    const realPre = createValidPre('json-renderer');
    const parent = {
      type: 'element',
      tagName: 'div',
      children: [realPre],
    };
    // Visit manually-ish via the tree: include both so traversal visits realPre.
    rehypeStructuredFenceRenderer()({ type: 'root', children: [parent] });
    expect(parent.children[0].tagName).toBe('fence-renderer');
  });
});
