import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  anyTrue,
  buildGeneratedImagePreview,
  buildImagePreview,
  calculateTotalFileSize,
  createFileAttachmentInfo,
  createFileObject,
  createProgressCallback,
  debounce,
  getChatSidebarClasses,
  handleFileDrop,
  handleFilePreview,
  lazyLoadFileData,
  MAX_FILES_PER_UPLOAD,
  revokeBlobUrls,
  revokeMessageBlobUrls,
  sortTopFiveConversations,
  validateFileCount,
  validateFileSize,
} from '../utils';

const hoisted = vi.hoisted(() => ({
  fileRegistryGetMock: vi.fn(),
}));

vi.mock('@/redux/slices/chat/fileRegistry', () => ({
  fileRegistry: {
    get: hoisted.fileRegistryGetMock,
  },
}));

vi.mock('@/lib/backendUrl', () => ({
  joinBackendUrl: (path) => `https://backend.test${path}`,
}));

class StubReader {
  readAsDataURL() {
    this.result = 'data:image/png;base64,AAAA';
    this.onload();
  }
}

function makeBlob(size = 12, type = 'image/png') {
  return { size, type };
}

describe('agent utils', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calculates file size for both legacy and modern file object shapes', () => {
    const total = calculateTotalFileSize([{ file: { size: 100 } }, { size: 250 }, {}]);
    expect(total).toBe(350);
  });

  it('validates total size and formats totalMB for arrays and single files', () => {
    const existing = [{ size: 1024 * 1024 }];
    const singleResult = validateFileSize(existing, { size: 1024 * 1024 });
    expect(singleResult.isValid).toBe(true);
    expect(singleResult.totalMB).toBe('2.00');

    const oversized = validateFileSize([{ size: 4 * 1024 * 1024 }], [{ size: 2 * 1024 * 1024 }]);
    expect(oversized.isValid).toBe(false);
  });

  describe('validateFileCount', () => {
    it('returns isValid true and correct count for files within the limit', () => {
      const files = Array.from(
        { length: MAX_FILES_PER_UPLOAD },
        (_, i) => new File(['x'], `file${i}.txt`, { type: 'text/plain' })
      );
      const result = validateFileCount(files);
      expect(result.isValid).toBe(true);
      expect(result.count).toBe(MAX_FILES_PER_UPLOAD);
    });

    it('returns isValid false when file count exceeds MAX_FILES_PER_UPLOAD', () => {
      const files = Array.from(
        { length: MAX_FILES_PER_UPLOAD + 1 },
        (_, i) => new File(['x'], `file${i}.txt`, { type: 'text/plain' })
      );
      const result = validateFileCount(files);
      expect(result.isValid).toBe(false);
      expect(result.count).toBe(MAX_FILES_PER_UPLOAD + 1);
    });

    it('returns isValid true for a single file', () => {
      const result = validateFileCount(new File(['x'], 'single.txt', { type: 'text/plain' }));
      expect(result.isValid).toBe(true);
      expect(result.count).toBe(1);
    });

    it('returns isValid true for an empty array', () => {
      const result = validateFileCount([]);
      expect(result.isValid).toBe(true);
      expect(result.count).toBe(0);
    });

    it('returns isValid true with count 0 for null or undefined', () => {
      expect(validateFileCount(null)).toEqual({ isValid: true, count: 0 });
      expect(validateFileCount(undefined)).toEqual({ isValid: true, count: 0 });
    });

    it('MAX_FILES_PER_UPLOAD is 10', () => {
      expect(MAX_FILES_PER_UPLOAD).toBe(10);
    });
  });

  it('creates file objects and attachment info with metadata', () => {
    const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test-preview');
    const imageFile = new File(['x'], 'photo.png', { type: 'image/png' });

    const fileObject = createFileObject(imageFile);
    const attachment = createFileAttachmentInfo(fileObject);

    expect(fileObject.preview).toBe('blob:test-preview');
    expect(fileObject.uploadStatus).toBe('idle');
    expect(fileObject.id).toContain('-');
    expect(attachment).toMatchObject({
      name: 'photo.png',
      type: 'image/png',
      uploadStatus: 'uploading',
      uploadProgress: 0,
    });

    createSpy.mockRestore();
  });

  it('creates upload progress callback and updates per-file progress states', () => {
    const onUpdate = vi.fn();
    const callback = createProgressCallback(
      [100, 100],
      [
        { name: 'a.txt', uploadProgress: 0, uploadStatus: 'idle' },
        { name: 'b.txt', uploadProgress: 0, uploadStatus: 'idle' },
      ],
      onUpdate
    );

    callback({ loaded: 50, total: 200 });
    callback({ loaded: 100, total: 200 });
    callback({ loaded: 200, total: 200 });

    const lastCall = onUpdate.mock.calls.at(-1)[0];
    expect(lastCall[0]).toMatchObject({ uploadProgress: 100, uploadStatus: 'completed' });
    expect(lastCall[1]).toMatchObject({ uploadProgress: 100, uploadStatus: 'completed' });
  });

  it('revokes preview blob URLs from selected files and messages', () => {
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    revokeBlobUrls([{ preview: 'blob:file-1' }, { preview: null }]);
    revokeMessageBlobUrls([
      { fileAttachments: [{ preview: 'blob:msg-1' }, { preview: 'https://cdn/file' }] },
      {},
    ]);

    expect(revokeSpy).toHaveBeenCalledWith('blob:file-1');
    expect(revokeSpy).toHaveBeenCalledWith('blob:msg-1');

    revokeSpy.mockRestore();
  });

  it('sorts top five conversations by last_message_at safely', () => {
    const sorted = sortTopFiveConversations([
      { id: '1', last_message_at: '2023-01-01T00:00:00Z' },
      { id: '2', last_message_at: '2023-01-03T00:00:00Z' },
      { id: '3', last_message_at: 'bad-date' },
      { id: '4', last_message_at: '2023-01-02T00:00:00Z' },
      { id: '5', last_message_at: '2023-01-04T00:00:00Z' },
      { id: '6', last_message_at: '2023-01-05T00:00:00Z' },
    ]);

    expect(sorted).toHaveLength(5);
    expect(sorted[0].id).toBe('6');
    expect(sortTopFiveConversations(null)).toEqual([]);

    const withMissingTimestamp = sortTopFiveConversations([
      { id: 'a', last_message_at: null },
      { id: 'b', last_message_at: '2023-01-01T00:00:00Z' },
    ]);
    expect(withMissingTimestamp[0].id).toBe('b');
  });

  it('lazy loads file data successfully via FileReader', async () => {
    const OriginalReader = global.FileReader;

    class SuccessfulReader {
      readAsDataURL() {
        this.result = 'data:text/plain;base64,SGVsbG8=';
        this.onload();
      }
    }

    global.FileReader = SuccessfulReader;
    const result = await lazyLoadFileData(new File(['Hello'], 'a.txt', { type: 'text/plain' }));
    expect(result).toBe('data:text/plain;base64,SGVsbG8=');
    global.FileReader = OriginalReader;
  });

  it('handles file preview from existing base64 data', async () => {
    const result = await handleFilePreview({
      name: 'existing.txt',
      type: 'text/plain',
      size: 12,
      data: 'data:text/plain;base64,QQ==',
    });

    expect(result).toMatchObject({
      success: true,
      data: {
        originalFile: {
          name: 'existing.txt',
          type: 'text/plain',
          data: 'data:text/plain;base64,QQ==',
        },
      },
    });
  });

  it('loads file preview from registry fileRefId and supports fileRef fallback', async () => {
    const OriginalReader = global.FileReader;

    class SuccessfulReader {
      readAsDataURL() {
        this.result = 'data:application/pdf;base64,AA==';
        this.onload();
      }
    }

    global.FileReader = SuccessfulReader;
    hoisted.fileRegistryGetMock.mockReturnValue(
      new File(['x'], 'doc.pdf', { type: 'application/pdf' })
    );

    const fromRegistry = await handleFilePreview({
      name: 'doc.pdf',
      type: 'application/pdf',
      size: 42,
      fileRefId: 'ref-1',
    });
    expect(fromRegistry.success).toBe(true);
    expect(hoisted.fileRegistryGetMock).toHaveBeenCalledWith('ref-1');

    const fromDirectRef = await handleFilePreview({
      name: 'doc2.pdf',
      type: 'application/pdf',
      size: 10,
      fileRef: new File(['y'], 'doc2.pdf', { type: 'application/pdf' }),
    });
    expect(fromDirectRef.success).toBe(true);

    global.FileReader = OriginalReader;
  });

  it('returns descriptive preview errors for read failures and missing data', async () => {
    const OriginalReader = global.FileReader;
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    class FailingReader {
      readAsDataURL() {
        this.onerror({ target: { error: new Error('read failed') } });
      }
    }

    global.FileReader = FailingReader;
    hoisted.fileRegistryGetMock.mockReturnValue(
      new File(['x'], 'broken.txt', { type: 'text/plain' })
    );

    const failed = await handleFilePreview(
      { name: 'broken.txt', type: 'text/plain', fileRefId: 'ref-2' },
      true
    );
    expect(failed.success).toBe(false);
    expect(failed.error.title).toContain('Failed to load preview');

    const failedWithoutDev = await handleFilePreview(
      { name: 'broken-no-dev.txt', type: 'text/plain', fileRefId: 'ref-3' },
      false
    );
    expect(failedWithoutDev.success).toBe(false);

    const missing = await handleFilePreview({ name: 'missing.txt', type: 'text/plain' });
    expect(missing.success).toBe(false);
    expect(missing.error.title).toContain('Unable to preview');

    consoleSpy.mockRestore();
    global.FileReader = OriginalReader;
  });

  it('handles file drops for size limits and per-file validation errors', () => {
    const validateFn = vi.fn((file) => (file.name.endsWith('.exe') ? 'Unsupported type' : null));

    const tooLarge = handleFileDrop(
      [new File(['x'.repeat(1024)], 'big.bin', { type: 'application/octet-stream' })],
      [{ size: 5 * 1024 * 1024 }],
      validateFn,
      {}
    );
    expect(tooLarge.success).toBe(false);
    expect(tooLarge.sizeError).toContain('exceeds the 5 MB limit');

    const mixed = handleFileDrop(
      [
        new File(['a'], 'safe.txt', { type: 'text/plain' }),
        new File(['b'], 'virus.exe', { type: 'application/octet-stream' }),
      ],
      [],
      validateFn,
      {}
    );

    expect(mixed.success).toBe(true);
    expect(mixed.validFiles).toHaveLength(1);
    expect(mixed.errors[0]).toContain('virus.exe');

    const onlyErrors = handleFileDrop(
      [new File(['x'], 'blocked.exe', { type: 'application/octet-stream' })],
      [],
      () => 'Blocked',
      {}
    );
    expect(onlyErrors.success).toBe(false);
  });

  it('builds chat sidebar classes based on expanded and preview-panel states', () => {
    const cn = (...values) => values.filter(Boolean).join(' ');

    const withPreview = getChatSidebarClasses(true, true, cn);
    expect(withPreview.contentContainer).toContain('lg:mx-0');
    expect(withPreview.quickPromptsInner).toContain('px-2');
    expect(withPreview.contentWrapper).toContain('flex-row');

    const noPreview = getChatSidebarClasses(false, false, cn);
    expect(noPreview.contentWrapper).toContain('flex-col');
    expect(noPreview.chatSection).toContain('flex-1');
  });

  it('debounces function calls and supports cancel', () => {
    vi.useFakeTimers();

    const fn = vi.fn();
    const debounced = debounce(fn, 50);

    debounced('a');
    debounced('b');
    vi.advanceTimersByTime(49);
    expect(fn).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledWith('b');

    debounced('c');
    debounced.cancel();
    vi.advanceTimersByTime(60);
    expect(fn).toHaveBeenCalledTimes(1);

    vi.useRealTimers();
  });

  it('skips dev logging branch when DEV flag is false', () => {
    vi.stubEnv('DEV', false);
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const onUpdate = vi.fn();

    const callback = createProgressCallback(
      [10],
      [{ name: 'a.txt', uploadProgress: 0, uploadStatus: 'idle' }],
      onUpdate
    );

    callback({ loaded: 10, total: 10 });

    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(logSpy).not.toHaveBeenCalled();

    logSpy.mockRestore();
    vi.unstubAllEnvs();
  });

  describe('buildGeneratedImagePreview', () => {
    let OriginalReader;
    beforeEach(() => {
      OriginalReader = global.FileReader;
      global.FileReader = StubReader;
    });
    afterEach(() => {
      global.FileReader = OriginalReader;
      vi.unstubAllGlobals?.();
    });

    it('uses the provided blob without fetching', async () => {
      const result = await buildGeneratedImagePreview({
        image: { file_name: 'gen.png', mime_type: 'image/png' },
        blob: makeBlob(99, 'image/png'),
      });
      expect(result.success).toBe(true);
      expect(result.data.originalFile).toMatchObject({
        name: 'gen.png',
        type: 'image/png',
        size: 99,
      });
    });

    it('fetches the stream_url with auth header when no blob is given', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        blob: () => Promise.resolve(makeBlob(50, 'image/jpeg')),
      });
      global.fetch = fetchMock;

      const result = await buildGeneratedImagePreview({
        image: { stream_url: '/stream/1' },
        token: 'tok-123',
      });

      expect(fetchMock).toHaveBeenCalledWith('https://backend.test/stream/1', {
        headers: { Authorization: 'Bearer tok-123' },
      });
      expect(result.success).toBe(true);
      // falls back to default name and blob.type
      expect(result.data.originalFile.name).toBe('generated-image');
      expect(result.data.originalFile.type).toBe('image/jpeg');
    });

    it('fetches without auth header when no token is provided', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        blob: () => Promise.resolve(makeBlob()),
      });
      global.fetch = fetchMock;

      await buildGeneratedImagePreview({ image: { stream_url: '/s' } });
      expect(fetchMock).toHaveBeenCalledWith('https://backend.test/s', { headers: {} });
    });

    it('returns failure when there is no stream_url and no blob', async () => {
      const result = await buildGeneratedImagePreview({ image: { file_name: 'x.png' } });
      expect(result.success).toBe(false);
      expect(result.error.title).toContain('x.png');
    });

    it('returns failure and logs in dev when the fetch is not ok', async () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 500 });

      const result = await buildGeneratedImagePreview({
        image: { stream_url: '/bad', file_name: 'bad.png' },
        isDev: true,
      });
      expect(result.success).toBe(false);
      expect(consoleSpy).toHaveBeenCalledWith('Generated image preview failed:', expect.anything());
      consoleSpy.mockRestore();
    });

    it('returns failure using default title when called with no args', async () => {
      const result = await buildGeneratedImagePreview();
      expect(result.success).toBe(false);
      expect(result.error.title).toContain('generated image');
    });
  });

  describe('buildImagePreview', () => {
    let OriginalReader;
    beforeEach(() => {
      OriginalReader = global.FileReader;
      global.FileReader = StubReader;
    });
    afterEach(() => {
      global.FileReader = OriginalReader;
    });

    it('uses the provided blob and alt text for the file name', async () => {
      const result = await buildImagePreview({
        alt: 'My Picture',
        mimeType: 'image/webp',
        blob: makeBlob(7, 'image/webp'),
      });
      expect(result.success).toBe(true);
      expect(result.data.originalFile).toMatchObject({
        name: 'My Picture',
        type: 'image/webp',
        size: 7,
      });
    });

    it('fetches a backend-relative src with the auth header', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        blob: () => Promise.resolve(makeBlob(20, 'image/png')),
      });
      global.fetch = fetchMock;

      const result = await buildImagePreview({ src: '/media/pic.png', token: 'abc' });
      expect(fetchMock).toHaveBeenCalledWith('https://backend.test/media/pic.png', {
        headers: { Authorization: 'Bearer abc' },
      });
      // name derived from src path
      expect(result.data.originalFile.name).toBe('pic.png');
    });

    it('fetches an absolute (direct) src without the auth header', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        blob: () => Promise.resolve(makeBlob()),
      });
      global.fetch = fetchMock;

      await buildImagePreview({ src: 'https://cdn.example.com/a.png', token: 'should-not-leak' });
      expect(fetchMock).toHaveBeenCalledWith('https://cdn.example.com/a.png', { headers: {} });
    });

    it('falls back to the generic image name when src has no filename', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        blob: () => Promise.resolve(makeBlob()),
      });
      const result = await buildImagePreview({ src: 'https://cdn.example.com/no-extension' });
      expect(result.data.originalFile.name).toBe('image');
    });

    it('returns failure when no src and no blob are provided', async () => {
      const result = await buildImagePreview({ alt: 'pic' });
      expect(result.success).toBe(false);
      expect(result.error.title).toContain('pic');
    });

    it('returns failure and logs in dev when fetch fails', async () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 404 });

      const result = await buildImagePreview({ src: '/media/missing.png', isDev: true });
      expect(result.success).toBe(false);
      expect(consoleSpy).toHaveBeenCalledWith('Image preview failed:', expect.anything());
      consoleSpy.mockRestore();
    });

    it('returns failure with default title when called with no args', async () => {
      const result = await buildImagePreview();
      expect(result.success).toBe(false);
      expect(result.error.title).toContain('image');
    });
  });

  describe('anyTrue', () => {
    it('returns false for no arguments', () => {
      expect(anyTrue()).toBe(false);
    });

    it('returns false when all values are false', () => {
      expect(anyTrue(false, false, false)).toBe(false);
    });

    it('returns true when at least one value is true', () => {
      expect(anyTrue(false, true, false)).toBe(true);
    });

    it('returns true when multiple values are true', () => {
      expect(anyTrue(true, true, true)).toBe(true);
    });

    it('returns false for falsy values', () => {
      expect(anyTrue(0, '', null, undefined, NaN)).toBe(false);
    });

    it('returns true for truthy values', () => {
      expect(anyTrue(1, 'hello', true)).toBe(true);
    });

    it('works with boolean expressions', () => {
      const status = 'loading';
      expect(anyTrue(status === 'loading', status === 'streaming')).toBe(true);
      expect(anyTrue(status === 'idle', status === 'streaming')).toBe(false);
    });

    it('works with mixed expressions and variables', () => {
      const isPending = false;
      const isLoading = true;
      const hasError = false;

      expect(anyTrue(isPending, isLoading, hasError)).toBe(true);
      expect(anyTrue(isPending, hasError)).toBe(false);
    });

    it('handles complex real-world scenarios', () => {
      const isHumanApprovalPending = true;
      const isApprovalActionPending = false;
      const status = 'idle';

      const isDisabled = anyTrue(
        isHumanApprovalPending,
        isApprovalActionPending,
        status === 'loading',
        status === 'streaming'
      );

      expect(isDisabled).toBe(true);
    });
  });
});
