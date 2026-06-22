import { describe, it, expect, beforeEach, vi } from 'vitest';

const { apiClientMock } = vi.hoisted(() => ({
  apiClientMock: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
    patch: vi.fn(),
  },
}));

vi.mock('@/lib/apiClient', () => ({ default: apiClientMock }));

vi.mock('@/constants', () => ({
  API_ENDPOINTS: {
    AGENTS: {
      UPLOAD_FILES: (agentId) => `/api/v1/agents/${agentId}/files/upload`,
      FILE_STATUS: (agentId, id) => `/api/v1/agents/${agentId}/files/${id}/status`,
      GET_FILE_CONTENT: (fileId) => `/api/v1/files/${fileId}/content`,
    },
  },
}));

import {
  uploadFiles,
  checkFileStatus,
  checkMultipleFileStatus,
  getFileContent,
} from '../fileUploadService';
import fileUploadDefault from '../fileUploadService';

describe('fileUploadService', () => {
  beforeEach(() => vi.clearAllMocks());

  describe('uploadFiles', () => {
    it('posts FormData to the upload endpoint and unwraps response.data', async () => {
      apiClientMock.post.mockResolvedValue({ data: { file_metadata_ids: ['m1'] } });
      const files = [new File(['a'], 'a.txt'), new File(['b'], 'b.txt')];

      const result = await uploadFiles('agent-1', files);

      expect(apiClientMock.post).toHaveBeenCalledTimes(1);
      const [url, formData, config] = apiClientMock.post.mock.calls[0];
      expect(url).toBe('/api/v1/agents/agent-1/files/upload');
      expect(formData).toBeInstanceOf(FormData);
      expect(formData.getAll('files')).toHaveLength(2);
      expect(config).toEqual({});
      expect(result).toEqual({ file_metadata_ids: ['m1'] });
    });

    it('returns raw response when no data field present', async () => {
      apiClientMock.post.mockResolvedValue({ status: 'ok' });
      const result = await uploadFiles('agent-2', []);
      expect(result).toEqual({ status: 'ok' });
    });

    it('wires onUploadProgress callback through the request config', async () => {
      apiClientMock.post.mockResolvedValue({ data: {} });
      const onProgress = vi.fn();

      await uploadFiles('agent-3', [new File(['x'], 'x.txt')], onProgress);

      const config = apiClientMock.post.mock.calls[0][2];
      expect(typeof config.onUploadProgress).toBe('function');
      config.onUploadProgress({ loaded: 5, total: 10 });
      expect(onProgress).toHaveBeenCalledWith(5, 10);
    });

    it('ignores onProgress when it is not a function', async () => {
      apiClientMock.post.mockResolvedValue({ data: {} });
      await uploadFiles('agent-4', [], 'not-a-fn');
      expect(apiClientMock.post.mock.calls[0][2]).toEqual({});
    });
  });

  describe('checkFileStatus', () => {
    it('GETs the status endpoint and unwraps data', async () => {
      apiClientMock.get.mockResolvedValue({ data: { status: 'ready' } });
      const result = await checkFileStatus('agent-1', 'meta-1');
      expect(apiClientMock.get).toHaveBeenCalledWith('/api/v1/agents/agent-1/files/meta-1/status');
      expect(result).toEqual({ status: 'ready' });
    });

    it('returns raw response without data', async () => {
      apiClientMock.get.mockResolvedValue('plain');
      const result = await checkFileStatus('a', 'b');
      expect(result).toBe('plain');
    });
  });

  describe('checkMultipleFileStatus', () => {
    it('checks each id and resolves all results', async () => {
      apiClientMock.get.mockImplementation((url) => Promise.resolve({ data: { url } }));
      const result = await checkMultipleFileStatus('agent-9', ['x', 'y']);
      expect(apiClientMock.get).toHaveBeenCalledTimes(2);
      expect(result).toEqual([
        { url: '/api/v1/agents/agent-9/files/x/status' },
        { url: '/api/v1/agents/agent-9/files/y/status' },
      ]);
    });

    it('returns empty array for empty input', async () => {
      const result = await checkMultipleFileStatus('agent-9', []);
      expect(result).toEqual([]);
      expect(apiClientMock.get).not.toHaveBeenCalled();
    });
  });

  describe('getFileContent', () => {
    it('GETs file content with signal and unwraps data', async () => {
      apiClientMock.get.mockResolvedValue({ data: { base64_content: 'abc' } });
      const signal = new AbortController().signal;
      const result = await getFileContent('file-1', signal);
      expect(apiClientMock.get).toHaveBeenCalledWith('/api/v1/files/file-1/content', { signal });
      expect(result).toEqual({ base64_content: 'abc' });
    });

    it('returns raw response when undefined signal and no data', async () => {
      apiClientMock.get.mockResolvedValue('raw');
      const result = await getFileContent('file-2');
      expect(apiClientMock.get).toHaveBeenCalledWith('/api/v1/files/file-2/content', {
        signal: undefined,
      });
      expect(result).toBe('raw');
    });
  });

  it('default export exposes the service functions', () => {
    expect(fileUploadDefault.uploadFiles).toBe(uploadFiles);
    expect(fileUploadDefault.checkFileStatus).toBe(checkFileStatus);
    expect(fileUploadDefault.checkMultipleFileStatus).toBe(checkMultipleFileStatus);
    expect(fileUploadDefault.getFileContent).toBe(getFileContent);
  });
});
