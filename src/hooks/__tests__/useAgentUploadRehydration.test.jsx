import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';

const dispatch = vi.hoisted(() => vi.fn());
vi.mock('react-redux', () => ({ useDispatch: () => dispatch }));

const storageMock = vi.hoisted(() => ({
  getAgentUploads: vi.fn(),
  removeAgentUpload: vi.fn(() => Promise.resolve()),
}));
vi.mock('@/lib/agentUploadStorage', () => storageMock);

const registerMock = vi.hoisted(() => vi.fn(() => 'ref-123'));
vi.mock('@/redux/slices/chat/fileRegistry', () => ({
  fileRegistry: { register: registerMock },
}));

vi.mock('@/redux/slices/agentChatSlice', () => ({
  rehydrateAgentUploads: (payload) => ({ type: 'agentChat/rehydrateAgentUploads', payload }),
}));

import { useAgentUploadRehydration } from '../useAgentUploadRehydration';

describe('useAgentUploadRehydration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    storageMock.getAgentUploads.mockResolvedValue([]);
  });

  it('does nothing without an agentId', async () => {
    renderHook(() => useAgentUploadRehydration(undefined));
    expect(storageMock.getAgentUploads).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('does not dispatch when there are no records', async () => {
    storageMock.getAgentUploads.mockResolvedValue([]);
    renderHook(() => useAgentUploadRehydration('agent-1'));
    await waitFor(() => expect(storageMock.getAgentUploads).toHaveBeenCalledWith('agent-1'));
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('deletes completed records and skips them in restore', async () => {
    storageMock.getAgentUploads.mockResolvedValue([{ fileId: 'done-1', status: 'completed' }]);
    renderHook(() => useAgentUploadRehydration('agent-1'));
    await waitFor(() => expect(storageMock.removeAgentUpload).toHaveBeenCalled());
    expect(storageMock.removeAgentUpload.mock.calls[0][0]).toBe('done-1');
    // only completed -> nothing to restore
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('marks stuck uploading records (no fileMetadataId) as interrupted', async () => {
    storageMock.getAgentUploads.mockResolvedValue([
      { fileId: 'u1', status: 'uploading', fileMetadataId: null, name: 'a.pdf' },
    ]);
    renderHook(() => useAgentUploadRehydration('agent-1'));
    await waitFor(() => expect(dispatch).toHaveBeenCalled());
    const action = dispatch.mock.calls[0][0];
    expect(action.payload.agentId).toBe('agent-1');
    const restored = action.payload.files[0];
    expect(restored.status).toBe('interrupted');
    expect(restored.fileRefId).toBeNull();
  });

  it('re-registers a blob and restores active records', async () => {
    const blob = new Blob(['hi'], { type: 'text/plain' });
    storageMock.getAgentUploads.mockResolvedValue([
      {
        fileId: 'r1',
        status: 'uploading',
        fileMetadataId: 'm1',
        name: 'b.txt',
        type: 'text/plain',
        blob,
      },
    ]);
    renderHook(() => useAgentUploadRehydration('agent-1'));
    await waitFor(() => expect(dispatch).toHaveBeenCalled());
    expect(registerMock).toHaveBeenCalledWith(expect.any(File), 'r1');
    const restored = dispatch.mock.calls[0][0].payload.files[0];
    expect(restored.fileRefId).toBe('ref-123');
  });

  it('restores active record without a blob (fileRefId null)', async () => {
    storageMock.getAgentUploads.mockResolvedValue([
      { fileId: 'r2', status: 'ready', fileMetadataId: 'm2', name: 'c.txt', type: 'text/plain' },
    ]);
    renderHook(() => useAgentUploadRehydration('agent-1'));
    await waitFor(() => expect(dispatch).toHaveBeenCalled());
    expect(registerMock).not.toHaveBeenCalled();
    const restored = dispatch.mock.calls[0][0].payload.files[0];
    expect(restored.fileRefId).toBeNull();
  });

  it('cancels on unmount before async resolves (no dispatch)', async () => {
    let resolveRecords;
    storageMock.getAgentUploads.mockReturnValue(
      new Promise((res) => {
        resolveRecords = res;
      })
    );
    const { unmount } = renderHook(() => useAgentUploadRehydration('agent-1'));
    unmount();
    resolveRecords([{ fileId: 'x', status: 'ready', fileMetadataId: 'm', name: 'n', type: 't' }]);
    await Promise.resolve();
    await Promise.resolve();
    expect(dispatch).not.toHaveBeenCalled();
  });
});
