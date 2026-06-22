import { describe, expect, it, vi } from 'vitest';

vi.mock('@/redux/slices/chat/preview-utils', () => ({
  tryParseJson: (value) => {
    if (typeof value !== 'string') return null;
    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  },
}));

import { extractDocumentData, hasDocumentDataMarkers } from '../document-data';

describe('document-data utils', () => {
  it('detects markers in raw content', () => {
    expect(hasDocumentDataMarkers('{"viewType":"preview","metadata":{}}')).toBe(true);
    expect(hasDocumentDataMarkers('no markers')).toBe(false);
    expect(hasDocumentDataMarkers(null)).toBe(false);
  });

  it('extracts preview payload from direct object and nested payload', () => {
    const direct = {
      metadata: { viewType: 'preview', title: 'doc' },
      data: 'x',
    };
    const nested = {
      payload: {
        metadata: { viewType: 'preview', title: 'inner' },
        data: 'y',
      },
    };

    expect(extractDocumentData(direct)).toEqual(direct);
    expect(extractDocumentData(nested)).toEqual(nested.payload);
  });

  it('extracts document data from json code blocks and fallback substrings', () => {
    const codeBlock = 'prefix ```json {"metadata":{"viewType":"preview"},"name":"a"} ``` suffix';
    const fallback =
      'noise {"name":"resume.pdf","metadata":{"type":"resume"},"data":"base64"} noise';

    expect(extractDocumentData(codeBlock)).toEqual(
      expect.objectContaining({ name: 'a', metadata: { viewType: 'preview' } })
    );
    expect(extractDocumentData(fallback)).toEqual(expect.objectContaining({ name: 'resume.pdf' }));
  });

  it('returns null for unsupported or empty content', () => {
    expect(extractDocumentData('')).toBeNull();
    expect(extractDocumentData('hello world')).toBeNull();
    expect(extractDocumentData(undefined)).toBeNull();
    expect(extractDocumentData(null)).toBeNull();
    expect(extractDocumentData('   ')).toBeNull();
  });

  it('detects document structure via metadata.type document/resume', () => {
    expect(extractDocumentData({ metadata: { type: 'resume' } })).toEqual({
      metadata: { type: 'resume' },
    });
    expect(extractDocumentData({ metadata: { type: 'document' } })).toEqual({
      metadata: { type: 'document' },
    });
  });

  it('detects document structure via metadata.filename and files_metadata', () => {
    expect(extractDocumentData({ metadata: { filename: 'a.pdf' } })).toEqual({
      metadata: { filename: 'a.pdf' },
    });
    expect(extractDocumentData({ metadata: { files_metadata: [{}] } })).toEqual({
      metadata: { files_metadata: [{}] },
    });
  });

  it('detects document structure via name + data/type/metadata keys', () => {
    expect(extractDocumentData({ name: 'doc', data: 'x' })).toEqual({ name: 'doc', data: 'x' });
    expect(extractDocumentData({ name: 'doc', type: 'pdf' })).toEqual({ name: 'doc', type: 'pdf' });
    expect(extractDocumentData({ name: 'doc', metadata: { a: 1 } })).toEqual({
      name: 'doc',
      metadata: { a: 1 },
    });
  });

  it('returns null for objects without document structure', () => {
    expect(extractDocumentData({ unrelated: true })).toBeNull();
    expect(extractDocumentData({ name: 'only-name' })).toBeNull();
    expect(extractDocumentData(42)).toBeNull();
  });

  it('returns null when metadata is not an object', () => {
    expect(extractDocumentData({ metadata: 'string-metadata' })).toBeNull();
  });

  it('extracts via fallback substring scanning', () => {
    const fallback = 'preamble {"name":"f.txt","data":"d"} trailing';
    expect(extractDocumentData(fallback)).toEqual(
      expect.objectContaining({ name: 'f.txt' })
    );
  });

  it('returns null when no braces in fallback scanning', () => {
    expect(extractDocumentData('plain string no braces here')).toBeNull();
  });

  it('skips code blocks that are empty and returns null', () => {
    expect(extractDocumentData('```json``` no document')).toBeNull();
  });

  it('extracts nested payload preview from a raw object', () => {
    const obj = { payload: { metadata: { viewType: 'preview' }, body: 'z' } };
    expect(extractDocumentData(obj)).toEqual(obj.payload);
  });
});

describe('hasDocumentDataMarkers edge cases', () => {
  it('requires all three markers', () => {
    expect(hasDocumentDataMarkers('"viewType" "preview"')).toBe(false);
    expect(hasDocumentDataMarkers('"viewType" "metadata"')).toBe(false);
    expect(hasDocumentDataMarkers('"preview" "metadata"')).toBe(false);
    expect(
      hasDocumentDataMarkers('{"viewType":"preview","metadata":{}}')
    ).toBe(true);
  });

  it('returns false for non-string input', () => {
    expect(hasDocumentDataMarkers(undefined)).toBe(false);
    expect(hasDocumentDataMarkers({})).toBe(false);
    expect(hasDocumentDataMarkers(123)).toBe(false);
  });
});
