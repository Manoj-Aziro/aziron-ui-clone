import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  buildGeneratedImagePreview,
  buildImagePreview,
  createProgressCallback,
} from '../utils';

// joinBackendUrl resolves backend-relative image paths. Mock it so we can assert
// exactly which URL gets fetched for relative vs absolute sources.
vi.mock('@/lib/backendUrl', () => ({
  joinBackendUrl: vi.fn((path) => `http://backend.test/${String(path).replace(/^\/+/, '')}`),
}));

import { joinBackendUrl } from '@/lib/backendUrl';

// fileRegistry is imported at module load even though these tests don't use it.
vi.mock('@/redux/slices/chat/fileRegistry', () => ({
  fileRegistry: { get: vi.fn() },
}));

/**
 * Replace global.FileReader with a deterministic stub. lazyLoadFileData (used
 * internally by both build*Preview helpers) reads the blob via FileReader, so we
 * control its result/failure here.
 */
function stubFileReader({ fail = false, result = 'data:image/png;base64,QQ==' } = {}) {
  const Original = global.FileReader;
  class StubReader {
    readAsDataURL() {
      if (fail) {
        this.onerror?.({ target: { error: new Error('reader failed') } });
      } else {
        this.result = result;
        this.onload?.();
      }
    }
  }
  global.FileReader = StubReader;
  return () => {
    global.FileReader = Original;
  };
}

describe('agent utils - image preview builders (coverage)', () => {
  let restoreReader;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    restoreReader?.();
    restoreReader = undefined;
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  describe('buildGeneratedImagePreview', () => {
    it('uses an already-downloaded blob without fetching', async () => {
      restoreReader = stubFileReader({ result: 'data:image/png;base64,AAAA' });
      const fetchSpy = vi.fn();
      vi.stubGlobal('fetch', fetchSpy);

      const blob = new Blob(['bytes'], { type: 'image/png' });
      const result = await buildGeneratedImagePreview({
        image: { file_name: 'gen.png', mime_type: 'image/png' },
        blob,
      });

      expect(fetchSpy).not.toHaveBeenCalled();
      expect(result.success).toBe(true);
      expect(result.data.originalFile).toMatchObject({
        name: 'gen.png',
        type: 'image/png',
        data: 'data:image/png;base64,AAAA',
        size: blob.size,
      });
      expect(result.data.showOriginal).toBe(true);
      expect(result.data.convertedData).toBeNull();
    });

    it('fetches the stream_url with an auth header when no blob is provided', async () => {
      restoreReader = stubFileReader();
      const responseBlob = new Blob(['x'], { type: 'image/jpeg' });
      const fetchSpy = vi.fn().mockResolvedValue({
        ok: true,
        blob: vi.fn().mockResolvedValue(responseBlob),
      });
      vi.stubGlobal('fetch', fetchSpy);

      const result = await buildGeneratedImagePreview({
        image: { file_name: 'remote.png', mime_type: 'image/png', stream_url: '/stream/1' },
        token: 'tok-123',
      });

      expect(joinBackendUrl).toHaveBeenCalledWith('/stream/1');
      expect(fetchSpy).toHaveBeenCalledWith('http://backend.test/stream/1', {
        headers: { Authorization: 'Bearer tok-123' },
      });
      expect(result.success).toBe(true);
      expect(result.data.originalFile.name).toBe('remote.png');
    });

    it('fetches without an auth header when no token is provided', async () => {
      restoreReader = stubFileReader();
      const fetchSpy = vi.fn().mockResolvedValue({
        ok: true,
        blob: vi.fn().mockResolvedValue(new Blob(['x'], { type: 'image/png' })),
      });
      vi.stubGlobal('fetch', fetchSpy);

      await buildGeneratedImagePreview({
        image: { stream_url: '/stream/2' },
      });

      expect(fetchSpy).toHaveBeenCalledWith('http://backend.test/stream/2', { headers: {} });
    });

    it('falls back to default name/type when image metadata is missing', async () => {
      restoreReader = stubFileReader({ result: 'data:image/png;base64,BBBB' });
      const blob = new Blob(['x'], { type: '' });
      const result = await buildGeneratedImagePreview({ image: {}, blob });

      expect(result.success).toBe(true);
      expect(result.data.originalFile.name).toBe('generated-image');
      expect(result.data.originalFile.type).toBe('image/png');
    });

    it('uses the blob type when image mime_type is absent', async () => {
      restoreReader = stubFileReader();
      const blob = new Blob(['x'], { type: 'image/webp' });
      const result = await buildGeneratedImagePreview({ image: { file_name: 'a.webp' }, blob });

      expect(result.data.originalFile.type).toBe('image/webp');
    });

    it('returns a failure object when there is no blob and no stream_url', async () => {
      const fetchSpy = vi.fn();
      vi.stubGlobal('fetch', fetchSpy);

      const result = await buildGeneratedImagePreview({ image: { file_name: 'nourl.png' } });

      expect(fetchSpy).not.toHaveBeenCalled();
      expect(result.success).toBe(false);
      expect(result.error.title).toContain('nourl.png');
    });

    it('returns a failure object when the fetch responds with a non-ok status', async () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const fetchSpy = vi.fn().mockResolvedValue({ ok: false, status: 500 });
      vi.stubGlobal('fetch', fetchSpy);

      const result = await buildGeneratedImagePreview({
        image: { file_name: 'bad.png', stream_url: '/stream/err' },
        isDev: true,
      });

      expect(result.success).toBe(false);
      expect(result.error.title).toContain('bad.png');
      expect(consoleSpy).toHaveBeenCalled();
      consoleSpy.mockRestore();
    });

    it('uses the generic failure title and skips logging when called with no args', async () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const fetchSpy = vi.fn();
      vi.stubGlobal('fetch', fetchSpy);

      const result = await buildGeneratedImagePreview();

      expect(result.success).toBe(false);
      expect(result.error.title).toContain('generated image');
      // isDev defaults to false -> no logging
      expect(consoleSpy).not.toHaveBeenCalled();
      consoleSpy.mockRestore();
    });
  });

  describe('buildImagePreview', () => {
    it('uses an already-downloaded blob without fetching', async () => {
      restoreReader = stubFileReader({ result: 'data:image/gif;base64,CCCC' });
      const fetchSpy = vi.fn();
      vi.stubGlobal('fetch', fetchSpy);

      const blob = new Blob(['x'], { type: 'image/gif' });
      const result = await buildImagePreview({ alt: 'My Pic', mimeType: 'image/gif', blob });

      expect(fetchSpy).not.toHaveBeenCalled();
      expect(result.success).toBe(true);
      expect(result.data.originalFile).toMatchObject({
        name: 'My Pic',
        type: 'image/gif',
        data: 'data:image/gif;base64,CCCC',
        size: blob.size,
      });
    });

    it('fetches a backend-relative src WITH the auth header', async () => {
      restoreReader = stubFileReader();
      const fetchSpy = vi.fn().mockResolvedValue({
        ok: true,
        blob: vi.fn().mockResolvedValue(new Blob(['x'], { type: 'image/png' })),
      });
      vi.stubGlobal('fetch', fetchSpy);

      const result = await buildImagePreview({ src: '/files/pic.png', token: 'secret' });

      expect(joinBackendUrl).toHaveBeenCalledWith('/files/pic.png');
      expect(fetchSpy).toHaveBeenCalledWith('http://backend.test/files/pic.png', {
        headers: { Authorization: 'Bearer secret' },
      });
      // name derived from the src path since no alt was supplied
      expect(result.data.originalFile.name).toBe('pic.png');
    });

    it('fetches an absolute http(s) src directly WITHOUT the auth header', async () => {
      restoreReader = stubFileReader();
      const fetchSpy = vi.fn().mockResolvedValue({
        ok: true,
        blob: vi.fn().mockResolvedValue(new Blob(['x'], { type: 'image/png' })),
      });
      vi.stubGlobal('fetch', fetchSpy);

      const result = await buildImagePreview({
        src: 'https://cdn.example.com/a/b/image.png',
        token: 'should-not-leak',
      });

      expect(joinBackendUrl).not.toHaveBeenCalled();
      expect(fetchSpy).toHaveBeenCalledWith('https://cdn.example.com/a/b/image.png', {
        headers: {},
      });
      expect(result.data.originalFile.name).toBe('image.png');
    });

    it('treats data: URLs as direct sources without an auth header', async () => {
      restoreReader = stubFileReader();
      const fetchSpy = vi.fn().mockResolvedValue({
        ok: true,
        blob: vi.fn().mockResolvedValue(new Blob(['x'], { type: 'image/png' })),
      });
      vi.stubGlobal('fetch', fetchSpy);

      await buildImagePreview({ src: 'data:image/png;base64,QQ==', token: 'tok' });

      expect(joinBackendUrl).not.toHaveBeenCalled();
      expect(fetchSpy).toHaveBeenCalledWith('data:image/png;base64,QQ==', { headers: {} });
    });

    it('treats protocol-relative URLs as direct sources', async () => {
      restoreReader = stubFileReader();
      const fetchSpy = vi.fn().mockResolvedValue({
        ok: true,
        blob: vi.fn().mockResolvedValue(new Blob(['x'], { type: 'image/png' })),
      });
      vi.stubGlobal('fetch', fetchSpy);

      await buildImagePreview({ src: '//cdn.example.com/x.png' });

      expect(joinBackendUrl).not.toHaveBeenCalled();
      expect(fetchSpy).toHaveBeenCalledWith('//cdn.example.com/x.png', { headers: {} });
    });

    it('prefers alt over the derived name', async () => {
      restoreReader = stubFileReader();
      const fetchSpy = vi.fn().mockResolvedValue({
        ok: true,
        blob: vi.fn().mockResolvedValue(new Blob(['x'], { type: 'image/png' })),
      });
      vi.stubGlobal('fetch', fetchSpy);

      const result = await buildImagePreview({ src: '/files/raw.png', alt: 'Pretty Name' });
      expect(result.data.originalFile.name).toBe('Pretty Name');
    });

    it('falls back to "image" when neither alt nor a derivable filename exists', async () => {
      restoreReader = stubFileReader();
      const fetchSpy = vi.fn().mockResolvedValue({
        ok: true,
        blob: vi.fn().mockResolvedValue(new Blob(['x'], { type: 'image/png' })),
      });
      vi.stubGlobal('fetch', fetchSpy);

      // path segment has no extension -> deriveImageName returns '' -> fallback 'image'
      const result = await buildImagePreview({ src: '/files/noextension' });
      expect(result.data.originalFile.name).toBe('image');
    });

    it('strips query/hash from src when deriving the file name', async () => {
      restoreReader = stubFileReader();
      const fetchSpy = vi.fn().mockResolvedValue({
        ok: true,
        blob: vi.fn().mockResolvedValue(new Blob(['x'], { type: 'image/png' })),
      });
      vi.stubGlobal('fetch', fetchSpy);

      const result = await buildImagePreview({ src: '/files/chart.svg?v=2#frag' });
      expect(result.data.originalFile.name).toBe('chart.svg');
    });

    it('returns a failure object when no blob and no src are provided', async () => {
      const fetchSpy = vi.fn();
      vi.stubGlobal('fetch', fetchSpy);

      const result = await buildImagePreview({ alt: 'whoops' });
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(result.success).toBe(false);
      expect(result.error.title).toContain('whoops');
    });

    it('returns a failure object on a non-ok fetch and logs when isDev is true', async () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const fetchSpy = vi.fn().mockResolvedValue({ ok: false, status: 404 });
      vi.stubGlobal('fetch', fetchSpy);

      const result = await buildImagePreview({ src: '/files/missing.png', isDev: true });

      expect(result.success).toBe(false);
      expect(consoleSpy).toHaveBeenCalled();
      consoleSpy.mockRestore();
    });

    it('returns a failure object when the FileReader fails during conversion', async () => {
      restoreReader = stubFileReader({ fail: true });
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      const blob = new Blob(['x'], { type: 'image/png' });
      const result = await buildImagePreview({ alt: 'bad-read', blob, isDev: true });

      expect(result.success).toBe(false);
      consoleSpy.mockRestore();
    });

    it('uses the blob type when mimeType is not supplied', async () => {
      restoreReader = stubFileReader();
      const blob = new Blob(['x'], { type: 'image/bmp' });
      const result = await buildImagePreview({ alt: 'no-mime', blob });
      expect(result.data.originalFile.type).toBe('image/bmp');
    });

    it('uses the generic failure title when called with no args', async () => {
      const fetchSpy = vi.fn();
      vi.stubGlobal('fetch', fetchSpy);

      const result = await buildImagePreview();
      expect(result.success).toBe(false);
      expect(result.error.title).toContain('image');
    });
  });

  describe('createProgressCallback - DEV logging branch', () => {
    it('logs progress when import.meta.env.DEV is true', () => {
      vi.stubEnv('DEV', true);
      const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      const onUpdate = vi.fn();

      const callback = createProgressCallback(
        [100, 100],
        [
          { name: 'a.txt', uploadProgress: 0, uploadStatus: 'idle' },
          { name: 'b.txt', uploadProgress: 0, uploadStatus: 'idle' },
        ],
        onUpdate
      );

      callback({ loaded: 150, total: 200 });

      expect(onUpdate).toHaveBeenCalledTimes(1);
      expect(logSpy).toHaveBeenCalledWith(
        'Upload progress:',
        expect.stringContaining('a.txt: 100%')
      );

      logSpy.mockRestore();
    });

    it('does nothing when progressEvent.total is absent', () => {
      const onUpdate = vi.fn();
      const callback = createProgressCallback([100], [{ name: 'a.txt' }], onUpdate);

      callback({ loaded: 50 });

      expect(onUpdate).not.toHaveBeenCalled();
    });
  });
});
