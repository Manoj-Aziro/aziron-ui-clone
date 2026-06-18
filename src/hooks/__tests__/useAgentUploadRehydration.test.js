import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

import { useAgentUploadRehydration } from '../useAgentUploadRehydration';
import { getAgentUploads, removeAgentUpload } from '@/lib/agentUploadStorage';
import { rehydrateAgentUploads } from '@/redux/slices/agentChatSlice';
import { fileRegistry } from '@/redux/slices/chat/fileRegistry';

// ---- Mocks ------------------------------------------------------------------

const mockDispatch = vi.fn();

vi.mock('react-redux', () => ({
  useDispatch: () => mockDispatch,
}));

vi.mock('@/lib/agentUploadStorage', () => ({
  getAgentUploads: vi.fn(),
  removeAgentUpload: vi.fn(),
}));

vi.mock('@/redux/slices/agentChatSlice', () => ({
  // Return an identifiable action object so we can assert what was dispatched
  rehydrateAgentUploads: vi.fn((payload) => ({
    type: 'agentChat/rehydrateAgentUploads',
    payload,
  })),
}));

vi.mock('@/redux/slices/chat/fileRegistry', () => ({
  fileRegistry: {
    register: vi.fn(),
  },
}));

// ---- Tests ------------------------------------------------------------------

describe('useAgentUploadRehydration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAgentUploads.mockResolvedValue([]);
    removeAgentUpload.mockResolvedValue(undefined);
    fileRegistry.register.mockReturnValue('ref-default');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('does nothing when no agentId is provided', async () => {
    renderHook(() => useAgentUploadRehydration(undefined));

    // Give the (non-)effect a tick to settle
    await Promise.resolve();

    expect(getAgentUploads).not.toHaveBeenCalled();
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('does not dispatch when there are no persisted records', async () => {
    getAgentUploads.mockResolvedValue([]);

    renderHook(() => useAgentUploadRehydration('agent-1'));

    await waitFor(() => expect(getAgentUploads).toHaveBeenCalledWith('agent-1'));

    // Empty list -> early return, no dispatch, no deletes
    expect(mockDispatch).not.toHaveBeenCalled();
    expect(removeAgentUpload).not.toHaveBeenCalled();
    expect(rehydrateAgentUploads).not.toHaveBeenCalled();
  });

  it('rehydrates a non-terminal record with a blob and re-registers the file', async () => {
    const blob = new Blob(['hello'], { type: 'text/plain' });
    const record = {
      fileId: 'req-1-0-doc.txt',
      agentId: 'agent-1',
      name: 'doc.txt',
      type: 'text/plain',
      status: 'uploaded',
      fileMetadataId: 'meta-1',
      blob,
    };
    getAgentUploads.mockResolvedValue([record]);
    fileRegistry.register.mockReturnValue('ref-123');

    renderHook(() => useAgentUploadRehydration('agent-1'));

    await waitFor(() => expect(mockDispatch).toHaveBeenCalledTimes(1));

    // The blob is re-registered as a File under the original fileId
    expect(fileRegistry.register).toHaveBeenCalledTimes(1);
    const [fileArg, idArg] = fileRegistry.register.mock.calls[0];
    expect(fileArg).toBeInstanceOf(File);
    expect(fileArg.name).toBe('doc.txt');
    expect(idArg).toBe('req-1-0-doc.txt');

    expect(rehydrateAgentUploads).toHaveBeenCalledWith({
      agentId: 'agent-1',
      files: [{ ...record, fileRefId: 'ref-123' }],
    });
    expect(removeAgentUpload).not.toHaveBeenCalled();
  });

  it('rehydrates a record without a blob with fileRefId null', async () => {
    const record = {
      fileId: 'req-2-0-noblob.txt',
      agentId: 'agent-1',
      name: 'noblob.txt',
      type: 'text/plain',
      status: 'processing',
      fileMetadataId: 'meta-2',
      blob: null,
    };
    getAgentUploads.mockResolvedValue([record]);

    renderHook(() => useAgentUploadRehydration('agent-1'));

    await waitFor(() => expect(mockDispatch).toHaveBeenCalledTimes(1));

    expect(fileRegistry.register).not.toHaveBeenCalled();
    expect(rehydrateAgentUploads).toHaveBeenCalledWith({
      agentId: 'agent-1',
      files: [{ ...record, fileRefId: null }],
    });
  });

  it('marks an interrupted upload (uploading + no fileMetadataId)', async () => {
    const blob = new Blob(['x'], { type: 'text/plain' });
    const record = {
      fileId: 'req-3-0-stuck.txt',
      agentId: 'agent-1',
      name: 'stuck.txt',
      type: 'text/plain',
      status: 'uploading',
      fileMetadataId: null,
      blob,
    };
    getAgentUploads.mockResolvedValue([record]);

    renderHook(() => useAgentUploadRehydration('agent-1'));

    await waitFor(() => expect(mockDispatch).toHaveBeenCalledTimes(1));

    // Interrupted path runs before blob re-registration -> no register call
    expect(fileRegistry.register).not.toHaveBeenCalled();
    expect(rehydrateAgentUploads).toHaveBeenCalledWith({
      agentId: 'agent-1',
      files: [{ ...record, fileRefId: null, status: 'interrupted' }],
    });
  });

  it('deletes completed records and does not restore them', async () => {
    const completed = {
      fileId: 'req-4-0-done.txt',
      agentId: 'agent-1',
      name: 'done.txt',
      type: 'text/plain',
      status: 'completed',
      fileMetadataId: 'meta-4',
      blob: null,
    };
    getAgentUploads.mockResolvedValue([completed]);

    renderHook(() => useAgentUploadRehydration('agent-1'));

    await waitFor(() => expect(removeAgentUpload).toHaveBeenCalledTimes(1));

    // removeAgentUpload is invoked via Array.map, so it receives (el, idx, arr);
    // assert only the first (meaningful) argument.
    expect(removeAgentUpload.mock.calls[0][0]).toBe('req-4-0-done.txt');

    // Only completed record -> nothing to restore -> no dispatch
    expect(mockDispatch).not.toHaveBeenCalled();
    expect(rehydrateAgentUploads).not.toHaveBeenCalled();
  });

  it('handles a mixed batch: restore some, delete completed', async () => {
    const completed = {
      fileId: 'c-1',
      agentId: 'agent-1',
      name: 'c.txt',
      type: 'text/plain',
      status: 'completed',
      fileMetadataId: 'm-c',
      blob: null,
    };
    const restorable = {
      fileId: 'r-1',
      agentId: 'agent-1',
      name: 'r.txt',
      type: 'text/plain',
      status: 'uploaded',
      fileMetadataId: 'm-r',
      blob: new Blob(['r'], { type: 'text/plain' }),
    };
    getAgentUploads.mockResolvedValue([completed, restorable]);
    fileRegistry.register.mockReturnValue('ref-r');

    renderHook(() => useAgentUploadRehydration('agent-1'));

    await waitFor(() => expect(mockDispatch).toHaveBeenCalledTimes(1));

    expect(removeAgentUpload).toHaveBeenCalledTimes(1);
    expect(removeAgentUpload.mock.calls[0][0]).toBe('c-1');
    expect(rehydrateAgentUploads).toHaveBeenCalledWith({
      agentId: 'agent-1',
      files: [{ ...restorable, fileRefId: 'ref-r' }],
    });
  });

  it('does not dispatch if unmounted before async work resolves (cancelled)', async () => {
    let resolveUploads;
    getAgentUploads.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveUploads = resolve;
        })
    );

    const { unmount } = renderHook(() => useAgentUploadRehydration('agent-1'));

    // Unmount before the getAgentUploads promise resolves -> cancelled = true
    unmount();

    resolveUploads([
      {
        fileId: 'late-1',
        agentId: 'agent-1',
        name: 'late.txt',
        type: 'text/plain',
        status: 'uploaded',
        fileMetadataId: 'm-late',
        blob: null,
      },
    ]);

    // Flush microtasks for the async IIFE
    await Promise.resolve();
    await Promise.resolve();

    expect(mockDispatch).not.toHaveBeenCalled();
    expect(rehydrateAgentUploads).not.toHaveBeenCalled();
  });
});
