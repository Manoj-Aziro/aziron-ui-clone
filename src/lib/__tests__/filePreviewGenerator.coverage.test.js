import { describe, it, expect, vi, afterEach } from 'vitest';
import { generateFilePreview } from '@/lib/filePreviewGenerator';

/**
 * The global FileReader is stubbed in src/test/setup.js with a minimal class
 * that does NOT actually read file contents (readAsDataURL is a no-op vi.fn and
 * readAsText is absent). The source under test relies on FileReader, so each
 * test that exercises a read path installs its own controllable FileReader.
 */
function makeFile(content, name, type) {
  return new File([content], name, { type });
}

/**
 * Install a FileReader mock on the global scope.
 * @param {object} opts
 * @param {string} [opts.result] - value to deliver via onload
 * @param {boolean} [opts.fail] - if true, trigger onerror instead
 */
function installFileReader({ result, fail } = {}) {
  global.FileReader = class MockFileReader {
    constructor() {
      this.onload = null;
      this.onerror = null;
      this.result = null;
    }
    readAsDataURL() {
      this.result = result;
      queueMicrotask(() => {
        if (fail) this.onerror(new Error('read failed'));
        else this.onload();
      });
    }
    readAsText() {
      this.result = result;
      queueMicrotask(() => {
        if (fail) this.onerror(new Error('read failed'));
        else this.onload();
      });
    }
  };
}

describe('generateFilePreview', () => {
  const OriginalFileReader = global.FileReader;

  afterEach(() => {
    global.FileReader = OriginalFileReader;
    vi.restoreAllMocks();
  });

  it('returns null when no file is provided', async () => {
    await expect(generateFilePreview(null)).resolves.toBeNull();
    await expect(generateFilePreview(undefined)).resolves.toBeNull();
  });

  it('returns a base64 data URL for image files', async () => {
    installFileReader({ result: 'data:image/png;base64,AAAA' });
    const file = makeFile('binarydata', 'photo.png', 'image/png');
    const result = await generateFilePreview(file);
    expect(result).toBe('data:image/png;base64,AAAA');
  });

  it('handles uppercase image MIME types via toLowerCase normalization', async () => {
    installFileReader({ result: 'data:image/jpeg;base64,BBBB' });
    const file = makeFile('xyz', 'photo.JPG', 'IMAGE/JPEG');
    const result = await generateFilePreview(file);
    expect(result).toBe('data:image/jpeg;base64,BBBB');
  });

  it('returns the pdf marker for PDF files', async () => {
    const file = makeFile('%PDF-1.4', 'doc.pdf', 'application/pdf');
    await expect(generateFilePreview(file)).resolves.toBe('pdf-preview');
  });

  it('returns first 500 chars of text/plain files', async () => {
    const longText = 'A'.repeat(1000);
    installFileReader({ result: longText });
    const file = makeFile(longText, 'notes.txt', 'text/plain');
    const result = await generateFilePreview(file);
    expect(result).toHaveLength(500);
    expect(result).toBe('A'.repeat(500));
  });

  it('returns full short text content for text/csv files', async () => {
    const csv = 'a,b,c\n1,2,3';
    installFileReader({ result: csv });
    const file = makeFile(csv, 'data.csv', 'text/csv');
    const result = await generateFilePreview(file);
    expect(result).toBe(csv);
  });

  it('returns the excel marker for legacy .xls files', async () => {
    const file = makeFile('xls', 'sheet.xls', 'application/vnd.ms-excel');
    await expect(generateFilePreview(file)).resolves.toBe('excel-preview');
  });

  it('returns the excel marker for .xlsx files', async () => {
    const file = makeFile(
      'xlsx',
      'sheet.xlsx',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    await expect(generateFilePreview(file)).resolves.toBe('excel-preview');
  });

  it('returns the docx marker for legacy .doc files', async () => {
    const file = makeFile('doc', 'letter.doc', 'application/msword');
    await expect(generateFilePreview(file)).resolves.toBe('docx-preview');
  });

  it('returns the docx marker for .docx files', async () => {
    const file = makeFile(
      'docx',
      'letter.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
    await expect(generateFilePreview(file)).resolves.toBe('docx-preview');
  });

  it('returns null for unsupported file types', async () => {
    const file = makeFile('zipdata', 'archive.zip', 'application/zip');
    await expect(generateFilePreview(file)).resolves.toBeNull();
  });

  it('returns null and logs when reading an image throws (error branch)', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    installFileReader({ fail: true });
    const file = makeFile('data', 'photo.png', 'image/png');
    const result = await generateFilePreview(file);
    expect(result).toBeNull();
    expect(consoleSpy).toHaveBeenCalledWith(
      'Error generating file preview:',
      expect.any(Error),
    );
  });

  it('returns null and logs when reading a text file throws (error branch)', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    installFileReader({ fail: true });
    const file = makeFile('hello', 'notes.txt', 'text/plain');
    const result = await generateFilePreview(file);
    expect(result).toBeNull();
    expect(consoleSpy).toHaveBeenCalled();
  });
});
