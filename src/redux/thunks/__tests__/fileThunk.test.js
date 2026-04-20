import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  registryGet: vi.fn(),
  extractErrorMessage: vi.fn(() => 'converted-error'),
  uploadFiles: vi.fn(),
  checkMultipleFileStatus: vi.fn(),
  generateFilePreview: vi.fn(),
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

import { checkFilesStatus, convertFilesToBase64, uploadAgentFiles } from '../fileThunk';

describe('fileThunk', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    global.FileReader = class {
      readAsDataURL(file) {
        this.result = `data:text/plain;base64,${file.name}`;
        if (this.onload) this.onload();
      }
    };
  });

  it('convertFilesToBase64 converts matched files from registry', async () => {
    const file = new File(['abc'], 'a.txt', { type: 'text/plain' });
    mocks.registryGet.mockReturnValue(file);

    const action = await convertFilesToBase64({ agentId: 'ag', fileMetadataIds: ['m1'] })(
      vi.fn(),
      () => ({
        agentChat: {
          chats: {
            ag: {
              uploadedFiles: [
                {
                  fileRefId: 'r1',
                  fileMetadataId: 'm1',
                  name: 'a.txt',
                  size: 3,
                  type: 'text/plain',
                },
              ],
            },
          },
        },
      }),
      undefined
    );

    expect(action.type).toBe('chat/convertFilesToBase64/fulfilled');
    expect(action.payload.convertedFiles[0]).toEqual(
      expect.objectContaining({ fileMetadataId: 'm1', uploadStatus: 'completed' })
    );
  });

  it('uploadAgentFiles uploads and maps previews/metadata ids', async () => {
    const files = [new File(['x'], 'x.txt', { type: 'text/plain' })];
    mocks.generateFilePreview.mockResolvedValue('preview-x');
    mocks.uploadFiles.mockResolvedValue({
      files: [{ file_name: 'x.txt', file_metadata_id: 'meta-1', status: 'uploaded' }],
    });

    const dispatch = vi.fn();
    const getState = vi.fn(() => ({
      agentChat: {
        chats: {
          ag: {
            uploadedFiles: [{ id: 'u1', status: 'uploading' }],
          },
        },
      },
    }));

    const action = await uploadAgentFiles({ agentId: 'ag', files })(dispatch, getState, undefined);

    expect(action.type).toBe('chat/uploadAgentFiles/fulfilled');
    expect(action.payload.files[0]).toEqual(
      expect.objectContaining({
        name: 'x.txt',
        fileMetadataId: 'meta-1',
        status: 'uploaded',
        preview: 'preview-x',
      })
    );
  });

  it('uploadAgentFiles returns rejected value when agent state missing', async () => {
    const action = await uploadAgentFiles({ agentId: 'missing', files: [] })(
      vi.fn(),
      () => ({ agentChat: { chats: {} }, flowChat: { chats: {} } }),
      undefined
    );

    expect(action.type).toBe('chat/uploadAgentFiles/rejected');
    expect(action.payload).toEqual({ agentId: 'missing', error: 'Agent not found' });
  });

  it('checkFilesStatus resolves status results', async () => {
    mocks.checkMultipleFileStatus.mockResolvedValue([
      { file_metadata_id: 'm1', status: 'completed' },
    ]);

    const action = await checkFilesStatus({ agentId: 'ag', fileMetadataIds: ['m1'] })(
      vi.fn(),
      () => ({}),
      undefined
    );

    expect(action.type).toBe('chat/checkFilesStatus/fulfilled');
    expect(action.payload).toEqual({
      agentId: 'ag',
      statusResults: [{ file_metadata_id: 'm1', status: 'completed' }],
    });
  });
});
