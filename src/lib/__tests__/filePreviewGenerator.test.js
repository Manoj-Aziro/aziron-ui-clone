import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { generateFilePreview } from '../filePreviewGenerator';

// The global setup mocks FileReader as a no-op (readAsDataURL never fires onload).
// Replace it locally with a stub whose read* methods synchronously invoke onload
// (or onerror) so the promise-wrapped readers actually resolve/reject.
let shouldError = false;
let dataUrlResult = 'data:image/png;base64,AAA';
let textResult = 'line1\nline2';

class WorkingFileReader {
  constructor() {
    this.onload = null;
    this.onerror = null;
    this.result = null;
  }
  _finish(result) {
    if (shouldError) {
      this.onerror?.(new Error('read failed'));
      return;
    }
    this.result = result;
    this.onload?.();
  }
  readAsDataURL() {
    queueMicrotask(() => this._finish(dataUrlResult));
  }
  readAsText() {
    queueMicrotask(() => this._finish(textResult));
  }
}

const makeFile = (type, name = 'f') => ({ type, name, size: 1 });

describe('filePreviewGenerator — generateFilePreview', () => {
  let originalFileReader;

  beforeEach(() => {
    originalFileReader = globalThis.FileReader;
    globalThis.FileReader = WorkingFileReader;
    shouldError = false;
    dataUrlResult = 'data:image/png;base64,AAA';
    textResult = 'line1\nline2';
  });

  afterEach(() => {
    globalThis.FileReader = originalFileReader;
    vi.restoreAllMocks();
  });

  it('returns null when no file given', async () => {
    expect(await generateFilePreview(null)).toBeNull();
    expect(await generateFilePreview(undefined)).toBeNull();
  });

  it('returns a data URL for images', async () => {
    const result = await generateFilePreview(makeFile('image/png'));
    expect(result).toBe('data:image/png;base64,AAA');
  });

  it('returns the pdf marker for pdf files', async () => {
    expect(await generateFilePreview(makeFile('application/pdf'))).toBe('pdf-preview');
  });

  it('returns first 500 chars for text/plain and text/csv', async () => {
    textResult = 'x'.repeat(800);
    const plain = await generateFilePreview(makeFile('text/plain'));
    expect(plain).toHaveLength(500);

    const csv = await generateFilePreview(makeFile('text/csv'));
    expect(csv).toHaveLength(500);
  });

  it('returns the excel marker for excel files', async () => {
    expect(await generateFilePreview(makeFile('application/vnd.ms-excel'))).toBe('excel-preview');
    expect(
      await generateFilePreview(
        makeFile('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      )
    ).toBe('excel-preview');
  });

  it('returns the docx marker for word documents', async () => {
    expect(await generateFilePreview(makeFile('application/msword'))).toBe('docx-preview');
    expect(
      await generateFilePreview(
        makeFile('application/vnd.openxmlformats-officedocument.wordprocessingml.document')
      )
    ).toBe('docx-preview');
  });

  it('returns null for unsupported file types', async () => {
    expect(await generateFilePreview(makeFile('application/zip'))).toBeNull();
  });

  it('handles uppercase mime types', async () => {
    expect(await generateFilePreview(makeFile('IMAGE/PNG'))).toBe('data:image/png;base64,AAA');
  });

  it('returns null and logs when the reader errors', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    shouldError = true;
    const result = await generateFilePreview(makeFile('image/png'));
    expect(result).toBeNull();
    expect(spy).toHaveBeenCalled();
  });
});
