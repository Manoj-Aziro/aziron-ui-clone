import { describe, expect, it, vi, beforeEach } from 'vitest';

const mockApi = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
}));
vi.mock('@/lib/apiClient', () => ({ default: mockApi }));

vi.mock('@/components/knowledge-hub/utils', () => ({
  removeDb: vi.fn(() => Promise.resolve()),
  formatToDDMMYYYY: vi.fn((d) => (d ? `fmt(${d})` : null)),
  initDB: vi.fn(() => Promise.resolve(mockDb)),
}));

const mockDb = vi.hoisted(() => {
  const store = { getAll: vi.fn(() => Promise.resolve([])) };
  return {
    transaction: vi.fn(() => ({ objectStore: vi.fn(() => store), done: Promise.resolve() })),
    __store: store,
  };
});

import apiClient from '@/lib/apiClient';
import { removeDb } from '@/components/knowledge-hub/utils';
import { logout } from '../authSlice';
import reducer, {
  addFilesFromFolders,
  removeTableDataById,
  toggleCheckbox,
  clearData,
  toggleModal,
  toggleInitialPage,
  setResourcesData,
  setTabValue,
  setResource,
  setFileValidationError,
  setIsLoading,
  setSelectedHubs,
  incrementSelectionResetToken,
  setCloudConnections,
  setSelectedConnection,
  setCloudLocation,
  toggleCloudItemSelection,
  setAllCloudItemsSelected,
  clearCloudItems,
  navigateCloudFolder,
  navigateCloudFolderBack,
  resetCloudNavigation,
  setFileStatusMap,
  updateFileStatus,
  setViewerFile,
  clearViewerFile,
  fetchKHubFiles,
  fetchCloudFiles,
  fetchFileStatuses,
  ingestCloudFiles,
} from '../kHubSlice';

const init = () => reducer(undefined, { type: '@@INIT' });

describe('kHubSlice reducers', () => {
  beforeEach(() => vi.clearAllMocks());

  it('has expected initial state', () => {
    const s = init();
    expect(s.tableData).toEqual([]);
    expect(s.tabValue).toBe('upload');
    expect(s.cloudLocation).toBe('my-drive');
    expect(s.fileStatusMap).toEqual({});
  });

  it('addFilesFromFolders appends and dedupes by id (array + single payload)', () => {
    let s = reducer(init(), addFilesFromFolders([{ id: 1 }, { id: 2 }]));
    expect(s.tableData).toHaveLength(2);
    s = reducer(s, addFilesFromFolders({ id: 2 })); // dup ignored
    expect(s.tableData).toHaveLength(2);
    s = reducer(s, addFilesFromFolders({ id: 3 }));
    expect(s.tableData).toHaveLength(3);
  });

  it('removeTableDataById removes and resets tab when empty', () => {
    let s = reducer(init(), addFilesFromFolders([{ id: 1 }, { id: 2 }]));
    s = reducer(s, setTabValue('cloud'));
    s = reducer(s, removeTableDataById(1));
    expect(s.tableData).toHaveLength(1);
    expect(s.tabValue).toBe('cloud'); // still has data
    s = reducer(s, removeTableDataById(2));
    expect(s.tableData).toHaveLength(0);
    expect(s.tabValue).toBe('upload'); // reset
  });

  it('toggleCheckbox replaces tableData', () => {
    const s = reducer(init(), toggleCheckbox([{ id: 9, isChecked: true }]));
    expect(s.tableData).toEqual([{ id: 9, isChecked: true }]);
  });

  it('clearData empties tableData', () => {
    let s = reducer(init(), addFilesFromFolders([{ id: 1 }]));
    s = reducer(s, clearData());
    expect(s.tableData).toEqual([]);
  });

  it('toggleModal(false) clears state and calls removeDb; toggleModal(true) sets open', () => {
    let s = reducer(init(), addFilesFromFolders([{ id: 1 }]));
    s = reducer(s, setResource({ id: 'r' }));
    s = reducer(s, toggleModal(false));
    expect(s.isModalOpen).toBe(false);
    expect(s.tableData).toEqual([]);
    expect(s.resource).toBeNull();
    expect(s.cloudFiles).toEqual([]);
    expect(removeDb).toHaveBeenCalled();

    s = reducer(s, toggleModal(true));
    expect(s.isModalOpen).toBe(true);
  });

  it('simple setters', () => {
    let s = init();
    s = reducer(s, toggleInitialPage(true));
    expect(s.isInitialPage).toBe(true);
    s = reducer(s, setResourcesData([{ a: 1 }]));
    expect(s.resourcesData).toEqual([{ a: 1 }]);
    s = reducer(s, setFileValidationError('bad'));
    expect(s.fileValidationError).toBe('bad');
    s = reducer(s, setIsLoading(true));
    expect(s.isLoading).toBe(true);
    s = reducer(s, setSelectedHubs([{ id: 1 }]));
    expect(s.selectedHubs).toEqual([{ id: 1 }]);
    s = reducer(s, setSelectedHubs(null)); // fallback []
    expect(s.selectedHubs).toEqual([]);
    s = reducer(s, incrementSelectionResetToken());
    expect(s.selectionResetToken).toBe(1);
  });

  it('setTabValue records previousTab', () => {
    const s = reducer(init(), setTabValue('cloud'));
    expect(s.tabValue).toBe('cloud');
    expect(s.previousTab).toBe('upload');
  });

  it('cloud connections + setSelectedConnection resets nav', () => {
    let s = reducer(init(), setCloudConnections([{ id: 'c1' }]));
    expect(s.cloudConnections).toEqual([{ id: 'c1' }]);
    s = reducer(s, setCloudConnections(null));
    expect(s.cloudConnections).toEqual([]);

    s = reducer(s, navigateCloudFolder({ path: '/a', itemId: 'x', name: 'A' }));
    s = reducer(s, setSelectedConnection({ id: 'c1' }));
    expect(s.selectedConnection).toEqual({ id: 'c1' });
    expect(s.cloudFolderPath).toBe('/');
    expect(s.cloudFolderHistory).toEqual([]);
    expect(s.cloudLocation).toBe('my-drive');
  });

  it('setCloudLocation resets nav', () => {
    let s = reducer(init(), navigateCloudFolder({ path: '/a', itemId: 'x', name: 'A' }));
    s = reducer(s, setCloudLocation('shared'));
    expect(s.cloudLocation).toBe('shared');
    expect(s.cloudFolderPath).toBe('/');
  });

  it('toggleCloudItemSelection adds then removes', () => {
    let s = reducer(init(), toggleCloudItemSelection({ id: 'i1' }));
    expect(s.selectedCloudItems).toHaveLength(1);
    s = reducer(s, toggleCloudItemSelection({ id: 'i1' })); // remove
    expect(s.selectedCloudItems).toHaveLength(0);
  });

  it('setAllCloudItemsSelected + clearCloudItems', () => {
    let s = reducer(init(), setAllCloudItemsSelected([{ id: 'a' }, { id: 'b' }]));
    expect(s.selectedCloudItems).toHaveLength(2);
    s = reducer(s, setAllCloudItemsSelected(null));
    expect(s.selectedCloudItems).toEqual([]);
    s = reducer(s, setAllCloudItemsSelected([{ id: 'a' }]));
    s = reducer(s, clearCloudItems());
    expect(s.selectedCloudItems).toEqual([]);
  });

  it('navigateCloudFolder / Back / reset', () => {
    let s = init();
    s = reducer(s, navigateCloudFolder({ path: '/a', itemId: 'x', name: 'A', driveId: 'd1' }));
    expect(s.cloudFolderHistory[0].name).toBe('Home'); // first push named Home
    expect(s.cloudFolderPath).toBe('/a');
    expect(s.cloudFolderDriveId).toBe('d1');

    s = reducer(s, navigateCloudFolder({ path: '/a/b', itemId: 'y', name: 'B' }));
    expect(s.cloudFolderHistory[1].name).toBe('B');

    s = reducer(s, navigateCloudFolderBack());
    expect(s.cloudFolderPath).toBe('/a');

    // back when only Home left
    s = reducer(s, navigateCloudFolderBack());
    expect(s.cloudFolderPath).toBe('/');

    // back on empty history is a no-op
    const before = s.cloudFolderPath;
    s = reducer(s, navigateCloudFolderBack());
    expect(s.cloudFolderPath).toBe(before);

    s = reducer(s, navigateCloudFolder({ path: '/z', itemId: 'z', name: 'Z' }));
    s = reducer(s, resetCloudNavigation());
    expect(s.cloudFolderPath).toBe('/');
    expect(s.cloudFolderHistory).toEqual([]);
  });

  it('setFileStatusMap + updateFileStatus (found and not-found branches)', () => {
    let s = reducer(
      init(),
      setFileStatusMap({ vectorDBId: 'v1', files: [{ id: 'f1', status: 'pending' }] })
    );
    expect(s.fileStatusMap.v1).toHaveLength(1);

    s = reducer(s, updateFileStatus({ vectorDBId: 'v1', fileId: 'f1', status: 'done' }));
    expect(s.fileStatusMap.v1[0].status).toBe('done');

    // file id not found -> no change
    s = reducer(s, updateFileStatus({ vectorDBId: 'v1', fileId: 'nope', status: 'x' }));
    expect(s.fileStatusMap.v1[0].status).toBe('done');

    // vectorDBId not in map -> no crash
    s = reducer(s, updateFileStatus({ vectorDBId: 'missing', fileId: 'f', status: 'x' }));
    expect(s.fileStatusMap.missing).toBeUndefined();
  });

  it('viewer file set + clear', () => {
    let s = reducer(init(), setViewerFile({ id: 'doc' }));
    expect(s.viewerFile).toEqual({ id: 'doc' });
    s = reducer(s, clearViewerFile());
    expect(s.viewerFile).toBeNull();
  });
});

describe('kHubSlice extraReducers', () => {
  it('fetchKHubFiles pending/fulfilled/rejected', () => {
    let s = reducer(init(), fetchKHubFiles.pending('', {}));
    expect(s.isFetchingFiles).toBe(true);
    expect(s.fetchFilesError).toBeNull();

    s = reducer(s, fetchKHubFiles.fulfilled([{ id: 1 }], '', {}));
    expect(s.isFetchingFiles).toBe(false);
    expect(s.tableData).toEqual([{ id: 1 }]);

    s = reducer(s, fetchKHubFiles.rejected(null, '', {}, 'boom'));
    expect(s.isFetchingFiles).toBe(false);
    expect(s.fetchFilesError).toBe('boom');
    expect(s.tableData).toEqual([]);
  });

  it('fetchCloudFiles pending/fulfilled/rejected', () => {
    let s = reducer(init(), fetchCloudFiles.pending('', {}));
    expect(s.isFetchingCloudFiles).toBe(true);
    s = reducer(s, fetchCloudFiles.fulfilled([{ id: 'a' }], '', {}));
    expect(s.isFetchingCloudFiles).toBe(false);
    expect(s.cloudFiles).toEqual([{ id: 'a' }]);
    s = reducer(s, fetchCloudFiles.rejected(null, '', {}, 'err'));
    expect(s.isFetchingCloudFiles).toBe(false);
    expect(s.cloudFiles).toEqual([]);
  });

  it('fetchFileStatuses pending/fulfilled/rejected', () => {
    let s = reducer(init(), fetchFileStatuses.pending('', 'v1'));
    expect(s.isFetchingFileStatuses).toBe(true);
    s = reducer(
      s,
      fetchFileStatuses.fulfilled({ vectorDBId: 'v1', files: [{ id: 'f' }] }, '', 'v1')
    );
    expect(s.isFetchingFileStatuses).toBe(false);
    expect(s.fileStatusMap.v1).toEqual([{ id: 'f' }]);
    s = reducer(s, fetchFileStatuses.rejected(null, '', 'v1', 'err'));
    expect(s.isFetchingFileStatuses).toBe(false);
  });

  it('ingestCloudFiles fulfilled clears selected cloud items', () => {
    let s = reducer(init(), setAllCloudItemsSelected([{ id: 'a' }]));
    s = reducer(s, ingestCloudFiles.fulfilled({ ok: true }, '', {}));
    expect(s.selectedCloudItems).toEqual([]);
  });

  it('logout resets entire slice', () => {
    let s = reducer(init(), setResource({ id: 'r' }));
    s = reducer(s, logout());
    expect(s.resource).toBeNull();
    expect(s.tableData).toEqual([]);
  });
});

describe('kHubSlice thunks (async bodies)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDb.__store.getAll.mockResolvedValue([]);
  });

  const run = (thunk, arg) => thunk(arg)(vi.fn(), () => ({}), undefined);

  it('fetchKHubFiles ADD mode returns []', async () => {
    const res = await run(fetchKHubFiles, { resourceId: 'r1', mode: 'add' });
    expect(res.payload).toEqual([]);
  });

  it('fetchKHubFiles edit mode merges api + idb data', async () => {
    apiClient.get.mockResolvedValue({
      data: {
        data: {
          collections: [{ id: 'a', name: 'A', created_at: '2024', files: [{ status: 'ok' }] }],
        },
      },
    });
    mockDb.__store.getAll.mockResolvedValue([{ id: 'b', name: 'B', date: '2024' }]);
    const res = await run(fetchKHubFiles, { resourceId: 'r1', mode: 'edit' });
    expect(res.payload).toHaveLength(2);
    expect(res.payload[0].id).toBe('a');
    expect(res.payload[1].id).toBe('b');
  });

  it('fetchKHubFiles handles api error -> rejectWithValue', async () => {
    apiClient.get.mockRejectedValue({ response: { data: { message: 'nope' } } });
    const res = await run(fetchKHubFiles, { resourceId: 'r1', mode: 'edit' });
    expect(res.type).toContain('rejected');
    expect(res.payload).toBe('nope');
  });

  it('fetchKHubFiles error fallback message', async () => {
    apiClient.get.mockRejectedValue(new Error('x'));
    const res = await run(fetchKHubFiles, { resourceId: 'r1', mode: 'edit' });
    expect(res.payload).toBe('Failed to fetch files');
  });

  it('fetchCloudFiles builds params and returns items', async () => {
    apiClient.get.mockResolvedValue({ data: { items: [{ id: 'i1' }] } });
    const res = await run(fetchCloudFiles, {
      connectionId: 'c1',
      itemId: 'x',
      path: '/folder',
      driveId: 'd1',
      location: 'shared',
    });
    expect(res.payload).toEqual([{ id: 'i1' }]);
    const url = apiClient.get.mock.calls[0][0];
    expect(url).toContain('itemId=x');
    expect(url).toContain('driveId=d1');
    expect(url).toContain('location=shared');
  });

  it('fetchCloudFiles default args + missing items -> []', async () => {
    apiClient.get.mockResolvedValue({ data: {} });
    const res = await run(fetchCloudFiles, { connectionId: 'c1' });
    expect(res.payload).toEqual([]);
  });

  it('fetchCloudFiles error', async () => {
    apiClient.get.mockRejectedValue({ response: { data: { error: 'bad' } } });
    const res = await run(fetchCloudFiles, { connectionId: 'c1' });
    expect(res.payload).toBe('bad');
  });

  it('fetchFileStatuses success + fallback files', async () => {
    apiClient.get.mockResolvedValue({ data: {} });
    const res = await run(fetchFileStatuses, 'v1');
    expect(res.payload).toEqual({ vectorDBId: 'v1', files: [] });
  });

  it('fetchFileStatuses error', async () => {
    apiClient.get.mockRejectedValue({});
    const res = await run(fetchFileStatuses, 'v1');
    expect(res.payload).toBe('Failed to fetch file statuses');
  });

  it('ingestCloudFiles maps items with config defaults', async () => {
    apiClient.post.mockResolvedValue({ data: { ok: true } });
    const res = await run(ingestCloudFiles, {
      vectorDBId: 'v1',
      connectionId: 'c1',
      items: [{ id: 'i1', name: 'n', size: 10, mimeType: 'text/plain' }],
    });
    expect(res.payload).toEqual({ ok: true });
    const body = apiClient.post.mock.calls[0][1];
    expect(body.items[0].mime_type).toBe('text/plain');
    expect(body.collection_strategy).toBe('separate');
    expect(body.embedding_config.provider).toBe('openai');
  });

  it('ingestCloudFiles honors custom config', async () => {
    apiClient.post.mockResolvedValue({ data: {} });
    await run(ingestCloudFiles, {
      vectorDBId: 'v1',
      connectionId: 'c1',
      items: [{ id: 'i1', name: 'n', size: 10, mime_type: 'app/pdf' }],
      config: {
        collection_strategy: 'merge',
        embedding_provider: 'cohere',
        embedding_model: 'm',
        chunk_size: 500,
        chunk_overlap: 50,
      },
    });
    const body = apiClient.post.mock.calls[0][1];
    expect(body.collection_strategy).toBe('merge');
    expect(body.embedding_config.chunk_size).toBe(500);
    expect(body.items[0].mime_type).toBe('app/pdf');
  });

  it('ingestCloudFiles error', async () => {
    apiClient.post.mockRejectedValue({});
    const res = await run(ingestCloudFiles, {
      vectorDBId: 'v1',
      connectionId: 'c1',
      items: [],
    });
    expect(res.payload).toBe('Failed to ingest files');
  });
});
