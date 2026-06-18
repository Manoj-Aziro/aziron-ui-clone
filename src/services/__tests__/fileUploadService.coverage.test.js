import { beforeEach, describe, expect, it, vi } from 'vitest';

const { post, get } = vi.hoisted(() => ({
  post: vi.fn(),
  get: vi.fn(),
}));

vi.mock('@/lib/apiClient', () => ({
  default: { post: (...a) => post(...a), get: (...a) => get(...a) },
}));

import {
  uploadFiles,
  checkFileStatus,
  checkMultipleFileStatus,
  getFileContent,
} from '../fileUploadService';
import fileUploadService from '../fileUploadService';

beforeEach(() => {
  post.mockReset();
  get.mockReset();
});

describe('uploadFiles', () => {
  it('appends every file to FormData and posts to the upload endpoint', async () => {
    post.mockResolvedValue({ data: { file_metadata_ids: ['m1', 'm2'] } });
    const f1 = new File(['hello'], 'a.txt', { type: 'text/plain' });
    const f2 = new File(['world'], 'b.txt', { type: 'text/plain' });

    const result = await uploadFiles('agent-1', [f1, f2]);

    expect(result).toEqual({ file_metadata_ids: ['m1', 'm2'] });
    expect(post).toHaveBeenCalledTimes(1);
    const [url, formData, config] = post.mock.calls[0];
    expect(url).toBe('/api/v1/agents/agent-1/files/upload');
    expect(formData).toBeInstanceOf(FormData);
    expect(formData.getAll('files')).toHaveLength(2);
    // No onProgress provided -> config has no progress handler
    expect(config).toEqual({});
  });

  it('wires onUploadProgress when a valid progress callback is supplied', async () => {
    post.mockResolvedValue({ data: { ok: true } });
    const onProgress = vi.fn();
    const file = new File(['x'], 'c.txt', { type: 'text/plain' });

    await uploadFiles('agent-2', [file], onProgress);

    const config = post.mock.calls[0][2];
    expect(typeof config.onUploadProgress).toBe('function');

    // Simulate axios firing the progress event -> our callback receives loaded/total
    config.onUploadProgress({ loaded: 50, total: 100 });
    expect(onProgress).toHaveBeenCalledWith(50, 100);
  });

  it('does not attach a progress handler when onProgress is not a function', async () => {
    post.mockResolvedValue({ data: {} });
    const file = new File(['y'], 'd.txt', { type: 'text/plain' });

    await uploadFiles('agent-3', [file], 'not-a-function');

    expect(post.mock.calls[0][2]).toEqual({});
  });

  it('returns the raw response when there is no .data field', async () => {
    const raw = { status: 'queued' };
    post.mockResolvedValue(raw);

    const result = await uploadFiles('agent-4', []);

    expect(result).toBe(raw);
  });

  it('handles a null response by returning the response itself', async () => {
    post.mockResolvedValue(null);
    const result = await uploadFiles('agent-5', []);
    expect(result).toBeNull();
  });

  it('propagates errors from the post call', async () => {
    const err = new Error('upload failed');
    post.mockRejectedValue(err);
    await expect(uploadFiles('agent-6', [])).rejects.toThrow('upload failed');
  });
});

describe('checkFileStatus', () => {
  it('gets the status endpoint and returns response.data', async () => {
    get.mockResolvedValue({ data: { status: 'ready' } });

    const result = await checkFileStatus('agent-1', 'meta-9');

    expect(result).toEqual({ status: 'ready' });
    expect(get).toHaveBeenCalledWith('/api/v1/agents/agent-1/files/meta-9/status');
  });

  it('falls back to the raw response when data is absent', async () => {
    const raw = { status: 'pending' };
    get.mockResolvedValue(raw);
    expect(await checkFileStatus('agent-1', 'meta-x')).toBe(raw);
  });
});

describe('checkMultipleFileStatus', () => {
  it('checks each id and resolves to an array of statuses', async () => {
    get.mockImplementation((url) =>
      Promise.resolve({ data: { url, status: 'ready' } })
    );

    const result = await checkMultipleFileStatus('agent-7', ['id1', 'id2', 'id3']);

    expect(result).toHaveLength(3);
    expect(get).toHaveBeenCalledTimes(3);
    expect(result.map((r) => r.url)).toEqual([
      '/api/v1/agents/agent-7/files/id1/status',
      '/api/v1/agents/agent-7/files/id2/status',
      '/api/v1/agents/agent-7/files/id3/status',
    ]);
  });

  it('returns an empty array when given no ids', async () => {
    const result = await checkMultipleFileStatus('agent-8', []);
    expect(result).toEqual([]);
    expect(get).not.toHaveBeenCalled();
  });

  it('rejects if any underlying status check rejects', async () => {
    get.mockRejectedValueOnce(new Error('boom'));
    get.mockResolvedValue({ data: { status: 'ready' } });
    await expect(
      checkMultipleFileStatus('agent-9', ['bad', 'good'])
    ).rejects.toThrow('boom');
  });
});

describe('getFileContent', () => {
  it('gets the content endpoint with the abort signal and returns data', async () => {
    get.mockResolvedValue({ data: { base64_content: 'abc', file_id: 'f1' } });
    const controller = new AbortController();

    const result = await getFileContent('f1', controller.signal);

    expect(result).toEqual({ base64_content: 'abc', file_id: 'f1' });
    expect(get).toHaveBeenCalledWith('/api/v1/files/f1/content', {
      signal: controller.signal,
    });
  });

  it('works without a signal and falls back to the raw response', async () => {
    const raw = { base64_content: 'zzz' };
    get.mockResolvedValue(raw);

    const result = await getFileContent('f2');

    expect(result).toBe(raw);
    expect(get).toHaveBeenCalledWith('/api/v1/files/f2/content', {
      signal: undefined,
    });
  });
});

describe('default export', () => {
  it('exposes all service functions', () => {
    expect(fileUploadService.uploadFiles).toBe(uploadFiles);
    expect(fileUploadService.checkFileStatus).toBe(checkFileStatus);
    expect(fileUploadService.checkMultipleFileStatus).toBe(checkMultipleFileStatus);
    expect(fileUploadService.getFileContent).toBe(getFileContent);
  });
});
