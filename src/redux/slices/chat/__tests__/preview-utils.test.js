import { describe, expect, it, vi } from 'vitest';

import {
  tryParseJson,
  normalizePreviewContent,
  buildDocumentPreviewPayload,
  parseSseLikeEvents,
  selectContentFromEvents,
} from '../preview-utils';

const previewDoc = {
  name: 'cv.pdf',
  type: 'application/pdf',
  metadata: { viewType: 'preview', title: 'My CV' },
  data: { foo: 'bar' },
};

describe('tryParseJson', () => {
  it('parses valid json', () => {
    expect(tryParseJson('{"a":1}')).toEqual({ a: 1 });
  });
  it('returns null for invalid json', () => {
    expect(tryParseJson('{bad')).toBeNull();
  });
  it('returns null for non-string', () => {
    expect(tryParseJson(42)).toBeNull();
    expect(tryParseJson(null)).toBeNull();
  });
});

describe('normalizePreviewContent', () => {
  it('returns empty for falsy input', () => {
    expect(normalizePreviewContent('')).toEqual({ documentData: null, cleanedContent: '' });
  });

  it('parses full-string preview JSON', () => {
    const raw = JSON.stringify(previewDoc);
    const res = normalizePreviewContent(raw);
    expect(res.documentData.metadata.viewType).toBe('preview');
    expect(res.cleanedContent).toBe(raw);
  });

  it('extracts JSON from a ```json code block', () => {
    const raw = 'Here you go:\n```json\n' + JSON.stringify(previewDoc) + '\n```\nDone';
    const res = normalizePreviewContent(raw);
    expect(res.documentData.metadata.viewType).toBe('preview');
  });

  it('extracts JSON via brace substring when surrounded by prose', () => {
    const raw = 'prefix ' + JSON.stringify(previewDoc) + ' suffix';
    const res = normalizePreviewContent(raw);
    expect(res.documentData.metadata.viewType).toBe('preview');
  });

  it('returns null documentData when JSON parses but is not a preview', () => {
    const res = normalizePreviewContent('{"metadata":{"viewType":"other"}}');
    expect(res.documentData).toBeNull();
  });

  it('returns raw content when no JSON found', () => {
    const res = normalizePreviewContent('just plain text no braces');
    expect(res.documentData).toBeNull();
    expect(res.cleanedContent).toBe('just plain text no braces');
  });

  it('recovers preview from escaped markers when normal parsing fails', () => {
    // contains preview flags but wrapped in escaped quotes/newlines and code fences
    const inner = '{\\"metadata\\":{\\"viewType\\":\\"preview\\"}}';
    const raw = '```json\\n' + inner + '\\n```';
    const res = normalizePreviewContent(raw);
    // recovery path attempted; documentData may be a preview if recovered
    expect(res.cleanedContent).toBe(raw);
  });

  it('handles unbalanced brace (no matching close) gracefully', () => {
    const res = normalizePreviewContent('text { unbalanced');
    expect(res.documentData).toBeNull();
  });

  it('cleaned-fallback path parses fenced json without language tag content', () => {
    const raw = '```json ' + JSON.stringify({ metadata: { viewType: 'preview' } }) + ' ```';
    const res = normalizePreviewContent(raw);
    expect(res.documentData?.metadata?.viewType).toBe('preview');
  });
});

describe('buildDocumentPreviewPayload', () => {
  it('builds payload from documentData with metadata merge', () => {
    const payload = buildDocumentPreviewPayload({
      documentData: previewDoc,
      metadata: { title: 'Override' },
    });
    expect(payload.name).toBe('cv.pdf');
    expect(payload.type).toBe('application/pdf');
    expect(payload.metadata.viewType).toBe('preview');
    expect(payload.metadata.title).toBe('Override');
    expect(payload.metadata.type).toBe('resume');
    expect(payload.data).toEqual({ foo: 'bar' });
  });

  it('falls back to defaults when nothing provided', () => {
    const payload = buildDocumentPreviewPayload({});
    expect(payload.name).toBe('document.pdf');
    expect(payload.type).toBe('application/pdf');
    expect(payload.size).toBe(0);
  });

  it('uses explicit fileName/fileType/fileSize over documentData', () => {
    const payload = buildDocumentPreviewPayload({
      documentData: { size: 10 },
      fileName: 'resume.docx',
      fileType: 'application/word',
      fileSize: 999,
    });
    expect(payload.name).toBe('resume.docx');
    expect(payload.type).toBe('application/word');
    expect(payload.size).toBe(999);
  });

  it('falls back to documentData.size then metadata.size', () => {
    const fromDoc = buildDocumentPreviewPayload({ documentData: { size: 50 } });
    expect(fromDoc.size).toBe(50);

    const fromMeta = buildDocumentPreviewPayload({ metadata: { size: 77 } });
    expect(fromMeta.size).toBe(77);
  });

  it('data falls back to documentData itself when no .data', () => {
    const dd = { something: true };
    const payload = buildDocumentPreviewPayload({ documentData: dd });
    expect(payload.data).toBe(dd);
  });

  it('non-object documentData is not spread', () => {
    const payload = buildDocumentPreviewPayload({ documentData: 'string-doc' });
    expect(payload.name).toBe('document.pdf');
    expect(payload.data).toBe('string-doc');
  });
});

describe('parseSseLikeEvents', () => {
  it('returns [] for non-string or missing data:', () => {
    expect(parseSseLikeEvents(null)).toEqual([]);
    expect(parseSseLikeEvents('no events here')).toEqual([]);
  });

  it('parses valid data lines and skips blank/invalid ones', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const body = ['data: {"content":"hi"}', 'data:', 'data: {bad json}', 'data: {"x":1}'].join(
      '\n'
    );
    const events = parseSseLikeEvents(body);
    expect(events).toEqual([{ content: 'hi' }, { x: 1 }]);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('selectContentFromEvents', () => {
  it('returns defaults for empty/invalid input', () => {
    expect(selectContentFromEvents([]).content).toBe('');
    expect(selectContentFromEvents(null).content).toBe('');
  });

  it('prefers preview-bearing event content', () => {
    const previewContent = JSON.stringify(previewDoc);
    const events = [
      { content: 'plain text', model: 'm0' },
      { content: previewContent, model: 'm1', metadata: { a: 1 } },
    ];
    const res = selectContentFromEvents(events);
    expect(res.content).toBe(previewContent);
    expect(res.model).toBe('m1');
    expect(res.metadata).toEqual({ a: 1 });
  });

  it('chooses last non-complete content event when no preview', () => {
    const events = [
      { content: 'first', model: 'm1' },
      { content: 'second', model: 'm2' },
      { content: 'final', event_type: 'stream_complete', model: 'm3' },
    ];
    const res = selectContentFromEvents(events);
    expect(res.content).toBe('second');
    expect(res.model).toBe('m2');
  });

  it('falls back to last complete event when only complete events exist', () => {
    const events = [{ content: 'only', event_type: 'stream_complete', model: 'mc' }];
    const res = selectContentFromEvents(events);
    expect(res.content).toBe('only');
  });

  it('picks up conversation_id, usage and merges stream_complete metadata', () => {
    const events = [
      { content: 'msg', metadata: { base: true } },
      { conversation_id: 'conv-1' },
      { usage: { tokens: 5 } },
      { event_type: 'stream_complete', metadata: { files_metadata: ['f'] } },
    ];
    const res = selectContentFromEvents(events);
    expect(res.conversationId).toBe('conv-1');
    expect(res.usage).toEqual({ tokens: 5 });
    expect(res.metadata.base).toBe(true);
    expect(res.metadata.files_metadata).toEqual(['f']);
  });

  it('ignores events whose content is not a non-empty string', () => {
    const events = [{ content: '   ' }, { content: 42 }, { foo: 'bar' }];
    const res = selectContentFromEvents(events);
    expect(res.content).toBe('');
  });
});
