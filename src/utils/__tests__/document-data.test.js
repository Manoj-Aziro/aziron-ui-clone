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
  });
});
