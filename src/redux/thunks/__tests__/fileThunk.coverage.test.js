import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  registryGet: vi.fn(),
  extractErrorMessage: vi.fn((err, fallback) => fallback),
  uploadFiles: vi.fn(),
  checkMultipleFileStatus: vi.fn(),
  generateFilePreview: vi.fn(async () => 'preview'),
  saveAgentUpload: vi.fn(async () => {}),
  updateAgentUpload: vi.fn(() => {}),
}));

vi.mock('../../slices/chat/fileRegistry', () => ({
  fileRegistry: {
    get: (...args) => mocks.registryGet(...args),
  },
}));
vi.mock('@/utils/chat-error-utils', () => ({
  extractErrorMessage: (...args) => mocks.extractErrorMessage(...args),
}));
vi.mock('@/services/fileUploadService', () => ({
  uploadFiles: (...args) => mocks.uploadFiles(...args),
  checkMultipleFileStatus: (...args) => mocks.checkMultipleFileStatus(...args),
}));
vi.mock('@/lib/filePreviewGenerator', () => ({
  generateFilePreview: (...args) => mocks.generateFilePreview(...args),
}));
vi.mock('@/lib/agentUploadStorage', () => ({
  saveAgentUpload: (...args) => mocks.saveAgentUpload(...args),
  updateAgentUpload: (...args) => mocks.updateAgentUpload(...args),
}));

import { checkFilesStatus, convertFilesToBase64, uploadAgentFiles } from '../fileThunk';

const makeFile = (name = 'f.txt') => new File(['data'], name, { type: 'text/plain' });

describe('fileThunk coverage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.extractErrorMessage.mockImplementation((err, fallback) => fallback);
    mocks.generateFilePreview.mockImplementation(async () => 'preview');
    mocks.saveAgentUpload.mockImplementation(async () => {});

    global.FileReader = class {
      readAsDataURL(file) {
        this.result = `data:text/plain;base64,${file.name}`;
        if (this.onload) this.onload();
      }
    };
  });

  describe('convertFilesToBase64', () => {
    it('returns empty list when no agent state exists', async () => {
      const action = await convertFilesToBase64({ agentId: 'none', fileMetadataIds: ['m'] })(
        vi.fn(),
        () => ({ agentChat: { chats: {} }, flowChat: { chats: {} } }),
        undefined
      );
      expect(action.type).toBe('chat/convertFilesToBase64/fulfilled');
      expect(action.payload.convertedFiles).toEqual([]);
    });

    it('marks a file not found in the registry', async () => {
      mocks.registryGet.mockReturnValue(null);
      const action = await convertFilesToBase64({ agentId: 'ag', fileMetadataIds: ['m1'] })(
        vi.fn(),
        () => ({
          agentChat: {
            chats: {
              ag: { uploadedFiles: [{ fileRefId: 'r1', fileMetadataId: 'm1', name: 'a.txt' }] },
            },
          },
        }),
        undefined
      );
      expect(action.payload.convertedFiles[0]).toEqual(
        expect.objectContaining({ data: null, error: 'File not found in registry' })
      );
    });

    it('falls back through flowChat state and handles base64 conversion errors', async () => {
      mocks.registryGet.mockReturnValue(makeFile('boom.txt'));
      global.FileReader = class {
        readAsDataURL() {
          if (this.onerror) this.onerror(new Error('reader failed'));
        }
      };
      const action = await convertFilesToBase64({ agentId: 'fa', fileMetadataIds: ['m2'] })(
        vi.fn(),
        () => ({
          agentChat: { chats: {} },
          flowChat: {
            chats: {
              fa: { uploadedFiles: [{ fileRefId: 'r2', fileMetadataId: 'm2', name: 'boom.txt' }] },
            },
          },
        }),
        undefined
      );
      expect(action.payload.convertedFiles[0]).toEqual(
        expect.objectContaining({ data: null, error: 'Failed to convert file' })
      );
    });

    it('rejects with converted error when getState throws', async () => {
      mocks.extractErrorMessage.mockReturnValue('prep-failed');
      const action = await convertFilesToBase64({ agentId: 'x', fileMetadataIds: ['m'] })(
        vi.fn(),
        () => {
          throw new Error('state read failed');
        },
        undefined
      );
      expect(action.type).toBe('chat/convertFilesToBase64/rejected');
      expect(action.payload).toEqual({ agentId: 'x', error: 'prep-failed' });
    });
  });

  describe('uploadAgentFiles', () => {
    const getStateAgent = (extra = {}) => () => ({
      agentChat: {
        chats: {
          ag: { uploadedFiles: [{ id: 'req-0-x.txt', status: 'uploading' }], ...extra },
        },
      },
    });

    it('persists to IDB for agent chats and dispatches progress', async () => {
      const file = makeFile('x.txt');
      mocks.uploadFiles.mockImplementation(async (_agentId, _files, cb) => {
        cb(50, 100);
        cb(10, 0); // indeterminate -> skipped
        return { files: [{ file_name: 'x.txt', file_metadata_id: 'meta-1', status: 'uploaded' }] };
      });
      const dispatch = vi.fn();
      const action = await uploadAgentFiles({ agentId: 'ag', files: [file] })(
        dispatch,
        getStateAgent(),
        undefined
      );
      expect(mocks.saveAgentUpload).toHaveBeenCalled();
      expect(mocks.updateAgentUpload).toHaveBeenCalled();
      expect(dispatch).toHaveBeenCalled();
      expect(action.payload.files[0].status).toBe('uploaded');
    });

    it('skips IDB persistence for flow chats', async () => {
      const file = makeFile('flow.txt');
      mocks.uploadFiles.mockResolvedValue({
        files: [{ file_name: 'flow.txt', file_metadata_id: 'fm', status: 'completed' }],
      });
      const getState = () => ({
        agentChat: { chats: {} },
        flowChat: { chats: { fl: { uploadedFiles: [] } } },
      });
      const action = await uploadAgentFiles({ agentId: 'fl', files: [file] })(
        vi.fn(),
        getState,
        undefined
      );
      expect(mocks.saveAgentUpload).not.toHaveBeenCalled();
      expect(action.payload.files[0].status).toBe('uploaded');
    });

    it('marks files errored when no metadata returned', async () => {
      const file = makeFile('nometa.txt');
      mocks.uploadFiles.mockResolvedValue({ files: [{ file_name: 'nometa.txt' }] });
      const action = await uploadAgentFiles({ agentId: 'ag', files: [file] })(
        vi.fn(),
        getStateAgent(),
        undefined
      );
      expect(action.payload.files[0]).toEqual(
        expect.objectContaining({
          status: 'error',
          fileMetadataId: null,
          error: 'Upload failed - no metadata returned',
        })
      );
    });

    it('marks files errored when status is not a completed status', async () => {
      const file = makeFile('bad.txt');
      mocks.uploadFiles.mockResolvedValue({
        files: [{ file_name: 'bad.txt', file_metadata_id: 'bm', status: 'failed' }],
      });
      const action = await uploadAgentFiles({ agentId: 'ag', files: [file] })(
        vi.fn(),
        getStateAgent(),
        undefined
      );
      expect(action.payload.files[0]).toEqual(
        expect.objectContaining({ status: 'error', error: 'Upload failed' })
      );
    });

    it('handles array and single-object upload responses', async () => {
      const file = makeFile('arr.txt');
      mocks.uploadFiles.mockResolvedValue([
        { file_name: 'arr.txt', file_metadata_id: 'am', status: 'uploaded' },
      ]);
      const action = await uploadAgentFiles({ agentId: 'ag', files: [file] })(
        vi.fn(),
        getStateAgent(),
        undefined
      );
      expect(action.payload.files[0].status).toBe('uploaded');

      mocks.uploadFiles.mockResolvedValue({
        file_name: 'arr.txt',
        file_metadata_id: 'sm',
        status: 'uploaded',
      });
      const action2 = await uploadAgentFiles({ agentId: 'ag', files: [file] })(
        vi.fn(),
        getStateAgent(),
        undefined
      );
      expect(action2.payload.files[0].fileMetadataId).toBe('sm');
    });

    it('rejects with converted error when upload throws', async () => {
      mocks.extractErrorMessage.mockReturnValue('upload-failed');
      mocks.uploadFiles.mockRejectedValue(new Error('network down'));
      const action = await uploadAgentFiles({ agentId: 'ag', files: [makeFile()] })(
        vi.fn(),
        getStateAgent(),
        undefined
      );
      expect(action.type).toBe('chat/uploadAgentFiles/rejected');
      expect(action.payload).toEqual({ agentId: 'ag', error: 'upload-failed' });
    });

    it('uses provided onProgress callback instead of the default', async () => {
      const file = makeFile('cb.txt');
      const onProgress = vi.fn();
      mocks.uploadFiles.mockImplementation(async (_a, _f, cb) => {
        expect(cb).toBe(onProgress);
        return { files: [{ file_name: 'cb.txt', file_metadata_id: 'cm', status: 'uploaded' }] };
      });
      await uploadAgentFiles({ agentId: 'ag', files: [file], onProgress })(
        vi.fn(),
        getStateAgent(),
        undefined
      );
      expect(mocks.uploadFiles).toHaveBeenCalled();
    });
  });

  describe('checkFilesStatus', () => {
    it('rejects with converted error on failure', async () => {
      mocks.extractErrorMessage.mockReturnValue('status-failed');
      mocks.checkMultipleFileStatus.mockRejectedValue(new Error('boom'));
      const action = await checkFilesStatus({ agentId: 'ag', fileMetadataIds: ['m'] })(
        vi.fn(),
        () => ({}),
        undefined
      );
      expect(action.type).toBe('chat/checkFilesStatus/rejected');
      expect(action.payload).toEqual({ agentId: 'ag', error: 'status-failed' });
    });
  });
});
