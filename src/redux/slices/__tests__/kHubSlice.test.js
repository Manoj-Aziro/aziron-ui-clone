import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ── Mock the network boundary (axios-like apiClient default export) ───────────
const get = vi.fn();
const post = vi.fn();
vi.mock('@/lib/apiClient', () => ({
  default: {
    get: (...a) => get(...a),
    post: (...a) => post(...a),
  },
}));

// ── Mock the knowledge-hub utils (IDB + formatting side effects) ──────────────
const removeDb = vi.fn(() => Promise.resolve());
const initDB = vi.fn();
const formatToDDMMYYYY = vi.fn((v) => (v ? `fmt:${v}` : 'N/A'));
vi.mock('@/components/knowledge-hub/utils', () => ({
  removeDb: (...a) => removeDb(...a),
  initDB: (...a) => initDB(...a),
  formatToDDMMYYYY: (...a) => formatToDDMMYYYY(...a),
}));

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
  closeKHubModal,
} from '../kHubSlice';
import { logout } from '../authSlice';

// Run a createAsyncThunk payload creator directly and unwrap the redux action.
async function runThunk(thunk, arg, api) {
  const action = await thunk(arg)(api.dispatch, api.getState, undefined);
  if (action?.meta?.rejectedWithValue) return { __rejected: true, payload: action.payload };
  if (action?.error) throw new Error(action.error.message);
  return action.payload;
}

const makeApi = () => ({ dispatch: vi.fn((a) => a), getState: vi.fn(() => ({})) });

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  get.mockReset();
  post.mockReset();
  removeDb.mockReset().mockResolvedValue(undefined);
  initDB.mockReset();
  formatToDDMMYYYY.mockReset().mockImplementation((v) => (v ? `fmt:${v}` : 'N/A'));
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('kHubSlice — initial state', () => {
  it('returns the initial state for an unknown action', () => {
    const state = reducer(undefined, { type: '@@INIT' });
    expect(state.tableData).toEqual([]);
    expect(state.tabValue).toBe('upload');
    expect(state.cloudLocation).toBe('my-drive');
    expect(state.fileStatusMap).toEqual({});
    expect(state.viewerFile).toBeNull();
  });
});

describe('kHubSlice — table reducers', () => {
  it('addFilesFromFolders appends and dedupes by id (array payload)', () => {
    const seed = { tableData: [{ id: 'a', name: 'a' }] };
    const state = reducer(seed, addFilesFromFolders([{ id: 'a', name: 'dup' }, { id: 'b', name: 'b' }]));
    expect(state.tableData.map((f) => f.id)).toEqual(['a', 'b']);
  });

  it('addFilesFromFolders wraps a single non-array payload', () => {
    const seed = { tableData: [] };
    const state = reducer(seed, addFilesFromFolders({ id: 'x', name: 'x' }));
    expect(state.tableData).toEqual([{ id: 'x', name: 'x' }]);
  });

  it('removeTableDataById removes the matching row', () => {
    const seed = { tableData: [{ id: 'a' }, { id: 'b' }], tabValue: 'manage' };
    const state = reducer(seed, removeTableDataById('a'));
    expect(state.tableData).toEqual([{ id: 'b' }]);
    expect(state.tabValue).toBe('manage');
  });

  it('removeTableDataById resets tab to default when table becomes empty', () => {
    const seed = { tableData: [{ id: 'a' }], tabValue: 'manage' };
    const state = reducer(seed, removeTableDataById('a'));
    expect(state.tableData).toEqual([]);
    expect(state.tabValue).toBe('upload');
  });

  it('toggleCheckbox replaces the whole tableData array', () => {
    const seed = { tableData: [{ id: 'a' }] };
    const next = [{ id: 'a', isChecked: true }];
    expect(reducer(seed, toggleCheckbox(next)).tableData).toEqual(next);
  });

  it('clearData empties the tableData', () => {
    const seed = { tableData: [{ id: 'a' }] };
    expect(reducer(seed, clearData()).tableData).toEqual([]);
  });
});

describe('kHubSlice — toggleModal', () => {
  it('opening (truthy payload) only sets isModalOpen, no side effects', () => {
    const seed = { tableData: [{ id: 'a' }], isModalOpen: null };
    const state = reducer(seed, toggleModal(true));
    expect(state.isModalOpen).toBe(true);
    expect(state.tableData).toEqual([{ id: 'a' }]);
    expect(removeDb).not.toHaveBeenCalled();
  });

  it('closing (falsy payload) clears data and fires removeDb side effect', () => {
    const seed = {
      tableData: [{ id: 'a' }],
      resource: { id: 1 },
      fileValidationError: 'err',
      cloudFiles: [{ id: 'c' }],
      selectedCloudItems: [{ id: 'c' }],
      cloudFolderPath: '/sub',
      cloudFolderItemId: 'fid',
      cloudFolderHistory: [{ path: '/' }],
      isModalOpen: true,
    };
    const state = reducer(seed, toggleModal(false));
    expect(state.isModalOpen).toBe(false);
    expect(state.tableData).toEqual([]);
    expect(state.resource).toBeNull();
    expect(state.fileValidationError).toBeNull();
    expect(state.cloudFiles).toEqual([]);
    expect(state.selectedCloudItems).toEqual([]);
    expect(state.cloudFolderPath).toBe('/');
    expect(state.cloudFolderItemId).toBe('');
    expect(state.cloudFolderHistory).toEqual([]);
    expect(removeDb).toHaveBeenCalledWith('kHubFilesDB');
  });
});

describe('kHubSlice — simple setters', () => {
  it('toggleInitialPage / setResourcesData / setResource / setFileValidationError / setIsLoading', () => {
    expect(reducer({}, toggleInitialPage(true)).isInitialPage).toBe(true);
    expect(reducer({}, setResourcesData([1, 2])).resourcesData).toEqual([1, 2]);
    expect(reducer({}, setResource({ id: 7 })).resource).toEqual({ id: 7 });
    expect(reducer({}, setFileValidationError('bad')).fileValidationError).toBe('bad');
    expect(reducer({}, setIsLoading(true)).isLoading).toBe(true);
  });

  it('setTabValue records previousTab', () => {
    const seed = { tabValue: 'upload', previousTab: null };
    const state = reducer(seed, setTabValue('manage'));
    expect(state.previousTab).toBe('upload');
    expect(state.tabValue).toBe('manage');
  });

  it('setSelectedHubs defaults to empty array on nullish payload', () => {
    expect(reducer({}, setSelectedHubs(['h1'])).selectedHubs).toEqual(['h1']);
    expect(reducer({}, setSelectedHubs(undefined)).selectedHubs).toEqual([]);
  });

  it('incrementSelectionResetToken increments', () => {
    const state = reducer({ selectionResetToken: 4 }, incrementSelectionResetToken());
    expect(state.selectionResetToken).toBe(5);
  });
});

describe('kHubSlice — cloud connection reducers', () => {
  it('setCloudConnections defaults to []', () => {
    expect(reducer({}, setCloudConnections([{ id: 1 }])).cloudConnections).toEqual([{ id: 1 }]);
    expect(reducer({}, setCloudConnections(null)).cloudConnections).toEqual([]);
  });

  it('setSelectedConnection resets cloud navigation state', () => {
    const seed = {
      selectedConnection: null,
      cloudFiles: [{ id: 'c' }],
      selectedCloudItems: [{ id: 'c' }],
      cloudFolderPath: '/x',
      cloudFolderItemId: 'i',
      cloudFolderDriveId: 'd',
      cloudFolderHistory: [{ path: '/' }],
      cloudLocation: 'shared',
    };
    const state = reducer(seed, setSelectedConnection({ id: 9 }));
    expect(state.selectedConnection).toEqual({ id: 9 });
    expect(state.cloudFiles).toEqual([]);
    expect(state.selectedCloudItems).toEqual([]);
    expect(state.cloudFolderPath).toBe('/');
    expect(state.cloudFolderItemId).toBe('');
    expect(state.cloudFolderDriveId).toBe('');
    expect(state.cloudFolderHistory).toEqual([]);
    expect(state.cloudLocation).toBe('my-drive');
  });

  it('setCloudLocation resets navigation but keeps location', () => {
    const seed = {
      cloudLocation: 'my-drive',
      cloudFiles: [{ id: 'c' }],
      cloudFolderPath: '/x',
      cloudFolderItemId: 'i',
      cloudFolderDriveId: 'd',
      cloudFolderHistory: [{ path: '/' }],
    };
    const state = reducer(seed, setCloudLocation('shared'));
    expect(state.cloudLocation).toBe('shared');
    expect(state.cloudFiles).toEqual([]);
    expect(state.cloudFolderPath).toBe('/');
    expect(state.cloudFolderItemId).toBe('');
    expect(state.cloudFolderDriveId).toBe('');
    expect(state.cloudFolderHistory).toEqual([]);
  });
});

describe('kHubSlice — cloud item selection reducers', () => {
  it('toggleCloudItemSelection adds when not present and removes when present', () => {
    let state = reducer({ selectedCloudItems: [] }, toggleCloudItemSelection({ id: 'a' }));
    expect(state.selectedCloudItems).toEqual([{ id: 'a' }]);
    state = reducer(state, toggleCloudItemSelection({ id: 'a' }));
    expect(state.selectedCloudItems).toEqual([]);
  });

  it('setAllCloudItemsSelected sets array (defaults to [])', () => {
    expect(reducer({}, setAllCloudItemsSelected([{ id: 'a' }])).selectedCloudItems).toEqual([
      { id: 'a' },
    ]);
    expect(reducer({}, setAllCloudItemsSelected(null)).selectedCloudItems).toEqual([]);
  });

  it('clearCloudItems empties the selection', () => {
    expect(reducer({ selectedCloudItems: [{ id: 'a' }] }, clearCloudItems()).selectedCloudItems).toEqual(
      []
    );
  });
});

describe('kHubSlice — cloud folder navigation reducers', () => {
  it('navigateCloudFolder pushes current location (first push labelled Home) and updates path', () => {
    const seed = {
      cloudFolderPath: '/',
      cloudFolderItemId: '',
      cloudFolderDriveId: '',
      cloudFolderHistory: [],
      cloudFiles: [{ id: 'old' }],
    };
    const state = reducer(
      seed,
      navigateCloudFolder({ path: '/docs', itemId: 'id1', name: 'Docs', driveId: 'drv' })
    );
    expect(state.cloudFolderHistory).toEqual([{ path: '/', itemId: '', driveId: '', name: 'Home' }]);
    expect(state.cloudFolderPath).toBe('/docs');
    expect(state.cloudFolderItemId).toBe('id1');
    expect(state.cloudFolderDriveId).toBe('drv');
    expect(state.cloudFiles).toEqual([]);
  });

  it('navigateCloudFolder uses provided name when history not empty and defaults driveId', () => {
    const seed = {
      cloudFolderPath: '/docs',
      cloudFolderItemId: 'id1',
      cloudFolderDriveId: 'drv',
      cloudFolderHistory: [{ path: '/', itemId: '', driveId: '', name: 'Home' }],
      cloudFiles: [],
    };
    const state = reducer(seed, navigateCloudFolder({ path: '/docs/sub', itemId: 'id2', name: 'Sub' }));
    expect(state.cloudFolderHistory[1]).toEqual({
      path: '/docs',
      itemId: 'id1',
      driveId: 'drv',
      name: 'Sub',
    });
    expect(state.cloudFolderDriveId).toBe('');
  });

  it('navigateCloudFolderBack pops and restores previous location', () => {
    const seed = {
      cloudFolderPath: '/docs/sub',
      cloudFolderItemId: 'id2',
      cloudFolderDriveId: 'd2',
      cloudFolderHistory: [{ path: '/docs', itemId: 'id1', driveId: 'd1', name: 'Docs' }],
      cloudFiles: [{ id: 'x' }],
    };
    const state = reducer(seed, navigateCloudFolderBack());
    expect(state.cloudFolderPath).toBe('/docs');
    expect(state.cloudFolderItemId).toBe('id1');
    expect(state.cloudFolderDriveId).toBe('d1');
    expect(state.cloudFiles).toEqual([]);
    expect(state.cloudFolderHistory).toEqual([]);
  });

  it('navigateCloudFolderBack with empty history is a no-op (defaults driveId branch)', () => {
    const seed = {
      cloudFolderPath: '/keep',
      cloudFolderItemId: 'keep',
      cloudFolderDriveId: 'd',
      cloudFolderHistory: [],
      cloudFiles: [{ id: 'x' }],
    };
    const state = reducer(seed, navigateCloudFolderBack());
    expect(state.cloudFolderPath).toBe('/keep');
    expect(state.cloudFiles).toEqual([{ id: 'x' }]);
  });

  it('navigateCloudFolderBack uses empty driveId fallback when prev has none', () => {
    const seed = {
      cloudFolderPath: '/sub',
      cloudFolderItemId: 'i',
      cloudFolderDriveId: 'd',
      cloudFolderHistory: [{ path: '/', itemId: '', name: 'Home' }],
      cloudFiles: [{ id: 'x' }],
    };
    const state = reducer(seed, navigateCloudFolderBack());
    expect(state.cloudFolderDriveId).toBe('');
  });

  it('resetCloudNavigation clears nav state', () => {
    const seed = {
      cloudFolderPath: '/x',
      cloudFolderItemId: 'i',
      cloudFolderHistory: [{ path: '/' }],
      cloudFiles: [{ id: 'x' }],
    };
    const state = reducer(seed, resetCloudNavigation());
    expect(state.cloudFolderPath).toBe('/');
    expect(state.cloudFolderItemId).toBe('');
    expect(state.cloudFolderHistory).toEqual([]);
    expect(state.cloudFiles).toEqual([]);
  });
});

describe('kHubSlice — file status reducers', () => {
  it('setFileStatusMap stores files by vectorDBId', () => {
    const state = reducer({ fileStatusMap: {} }, setFileStatusMap({ vectorDBId: 'db1', files: [{ id: 'f' }] }));
    expect(state.fileStatusMap.db1).toEqual([{ id: 'f' }]);
  });

  it('updateFileStatus updates a matching file status', () => {
    const seed = { fileStatusMap: { db1: [{ id: 'f', status: 'pending' }] } };
    const state = reducer(seed, updateFileStatus({ vectorDBId: 'db1', fileId: 'f', status: 'done' }));
    expect(state.fileStatusMap.db1[0].status).toBe('done');
  });

  it('updateFileStatus is a no-op when vectorDBId is unknown', () => {
    const seed = { fileStatusMap: { db1: [{ id: 'f', status: 'pending' }] } };
    const state = reducer(seed, updateFileStatus({ vectorDBId: 'missing', fileId: 'f', status: 'done' }));
    expect(state.fileStatusMap.db1[0].status).toBe('pending');
  });

  it('updateFileStatus is a no-op when fileId not found', () => {
    const seed = { fileStatusMap: { db1: [{ id: 'f', status: 'pending' }] } };
    const state = reducer(seed, updateFileStatus({ vectorDBId: 'db1', fileId: 'nope', status: 'done' }));
    expect(state.fileStatusMap.db1[0].status).toBe('pending');
  });
});

describe('kHubSlice — viewer reducers', () => {
  it('setViewerFile and clearViewerFile', () => {
    let state = reducer({ viewerFile: null }, setViewerFile({ id: 'v' }));
    expect(state.viewerFile).toEqual({ id: 'v' });
    state = reducer(state, clearViewerFile());
    expect(state.viewerFile).toBeNull();
  });
});

describe('kHubSlice — fetchKHubFiles thunk', () => {
  it('returns [] immediately in ADD mode without hitting the API', async () => {
    const api = makeApi();
    const payload = await runThunk(fetchKHubFiles, { resourceId: 'r1', mode: 'add' }, api);
    expect(payload).toEqual([]);
    expect(get).not.toHaveBeenCalled();
  });

  it('merges API collections with IndexedDB store data on success', async () => {
    get.mockResolvedValue({
      data: {
        data: {
          collections: [
            {
              name: 'Doc1',
              metadata: { file_size: 123 },
              created_at: '2024-01-01',
              id: 'c1',
              files: [{ status: 'ready' }],
            },
            {}, // exercises all the ?. fallbacks
          ],
        },
      },
    });
    const tx = {
      objectStore: () => ({ getAll: () => Promise.resolve([{ name: 'Local', size: 10, date: '2024-02-02', id: 'l1' }]) }),
      done: Promise.resolve(),
    };
    initDB.mockResolvedValue({ transaction: () => tx });

    const api = makeApi();
    const payload = await runThunk(fetchKHubFiles, { resourceId: 'r1', mode: 'edit' }, api);

    expect(get).toHaveBeenCalledWith('/api/v1/vectordb/r1/collections');
    expect(payload).toHaveLength(3);
    expect(payload[0]).toMatchObject({ name: 'Doc1', size: 123, id: 'c1', status: 'ready', isChecked: false });
    expect(payload[1]).toMatchObject({ name: 'N/A', size: null, id: undefined });
    expect(payload[2]).toMatchObject({ name: 'Local', size: 10, id: 'l1', isChecked: false });
  });

  it('rejects with API message on failure', async () => {
    get.mockRejectedValue({ response: { data: { message: 'boom' } } });
    initDB.mockResolvedValue({ transaction: () => ({ objectStore: () => ({ getAll: () => Promise.resolve([]) }), done: Promise.resolve() }) });
    const api = makeApi();
    const res = await runThunk(fetchKHubFiles, { resourceId: 'r1', mode: 'edit' }, api);
    expect(res.__rejected).toBe(true);
    expect(res.payload).toBe('boom');
  });

  it('rejects with default message when no API message present', async () => {
    get.mockRejectedValue(new Error('network'));
    initDB.mockResolvedValue({ transaction: () => ({ objectStore: () => ({ getAll: () => Promise.resolve([]) }), done: Promise.resolve() }) });
    const api = makeApi();
    const res = await runThunk(fetchKHubFiles, { resourceId: 'r1', mode: 'edit' }, api);
    expect(res.__rejected).toBe(true);
    expect(res.payload).toBe('Failed to fetch files');
  });
});

describe('kHubSlice — fetchCloudFiles thunk', () => {
  it('builds query params from all provided args and returns items', async () => {
    get.mockResolvedValue({ data: { items: [{ id: 'i1' }] } });
    const api = makeApi();
    const payload = await runThunk(
      fetchCloudFiles,
      { connectionId: 'cn1', itemId: 'it', path: '/docs', driveId: 'drv', location: 'shared' },
      api
    );
    expect(payload).toEqual([{ id: 'i1' }]);
    const url = get.mock.calls[0][0];
    expect(url).toContain('/api/v1/cloud-storage/cn1/files?');
    expect(url).toContain('itemId=it');
    expect(url).toContain('path=%2Fdocs');
    expect(url).toContain('driveId=drv');
    expect(url).toContain('location=shared');
  });

  it('omits root path and empty params, returns [] when items missing', async () => {
    get.mockResolvedValue({ data: {} });
    const api = makeApi();
    const payload = await runThunk(fetchCloudFiles, { connectionId: 'cn1' }, api);
    expect(payload).toEqual([]);
    const url = get.mock.calls[0][0];
    expect(url).toBe('/api/v1/cloud-storage/cn1/files?');
  });

  it('rejects with API error then default message', async () => {
    get.mockRejectedValueOnce({ response: { data: { error: 'cloud-fail' } } });
    const api = makeApi();
    const r1 = await runThunk(fetchCloudFiles, { connectionId: 'cn1' }, api);
    expect(r1.payload).toBe('cloud-fail');

    get.mockRejectedValueOnce(new Error('x'));
    const r2 = await runThunk(fetchCloudFiles, { connectionId: 'cn1' }, api);
    expect(r2.payload).toBe('Failed to list OneDrive files');
  });
});

describe('kHubSlice — fetchFileStatuses thunk', () => {
  it('returns vectorDBId and files on success', async () => {
    get.mockResolvedValue({ data: { files: [{ id: 'f1' }] } });
    const api = makeApi();
    const payload = await runThunk(fetchFileStatuses, 'db1', api);
    expect(get).toHaveBeenCalledWith('/api/v1/vectordb/db1/files');
    expect(payload).toEqual({ vectorDBId: 'db1', files: [{ id: 'f1' }] });
  });

  it('defaults files to [] when missing', async () => {
    get.mockResolvedValue({ data: {} });
    const api = makeApi();
    const payload = await runThunk(fetchFileStatuses, 'db1', api);
    expect(payload).toEqual({ vectorDBId: 'db1', files: [] });
  });

  it('rejects with API error then default message', async () => {
    get.mockRejectedValueOnce({ response: { data: { error: 'status-fail' } } });
    const api = makeApi();
    const r1 = await runThunk(fetchFileStatuses, 'db1', api);
    expect(r1.payload).toBe('status-fail');

    get.mockRejectedValueOnce({});
    const r2 = await runThunk(fetchFileStatuses, 'db1', api);
    expect(r2.payload).toBe('Failed to fetch file statuses');
  });
});

describe('kHubSlice — ingestCloudFiles thunk', () => {
  it('maps items with config overrides and returns response data', async () => {
    post.mockResolvedValue({ data: { ok: true } });
    const api = makeApi();
    const payload = await runThunk(
      ingestCloudFiles,
      {
        vectorDBId: 'db1',
        connectionId: 'cn1',
        items: [{ id: 'i1', name: 'n1', size: 5, mime_type: 'application/pdf' }],
        config: {
          collection_strategy: 'merged',
          embedding_provider: 'cohere',
          embedding_model: 'm',
          chunk_size: 500,
          chunk_overlap: 50,
        },
      },
      api
    );
    expect(payload).toEqual({ ok: true });
    const [url, body] = post.mock.calls[0];
    expect(url).toBe('/api/v1/vectordb/db1/ingest-from-cloud');
    expect(body.connection_id).toBe('cn1');
    expect(body.items).toEqual([{ item_id: 'i1', name: 'n1', size: 5, mime_type: 'application/pdf' }]);
    expect(body.collection_strategy).toBe('merged');
    expect(body.embedding_config).toEqual({
      provider: 'cohere',
      model: 'm',
      chunk_size: 500,
      chunk_overlap: 50,
    });
  });

  it('applies all defaults when config omitted and uses mimeType fallback', async () => {
    post.mockResolvedValue({ data: { ok: 1 } });
    const api = makeApi();
    await runThunk(
      ingestCloudFiles,
      { vectorDBId: 'db1', connectionId: 'cn1', items: [{ id: 'i1', name: 'n1', size: 1, mimeType: 'text/plain' }] },
      api
    );
    const body = post.mock.calls[0][1];
    expect(body.items[0].mime_type).toBe('text/plain');
    expect(body.collection_strategy).toBe('separate');
    expect(body.embedding_config).toEqual({
      provider: 'openai',
      model: 'text-embedding-3-small',
      chunk_size: 1000,
      chunk_overlap: 200,
    });
  });

  it('defaults mime_type to empty string when neither key is present', async () => {
    post.mockResolvedValue({ data: {} });
    const api = makeApi();
    await runThunk(
      ingestCloudFiles,
      { vectorDBId: 'db1', connectionId: 'cn1', items: [{ id: 'i1', name: 'n1', size: 1 }] },
      api
    );
    expect(post.mock.calls[0][1].items[0].mime_type).toBe('');
  });

  it('rejects with API error then default message', async () => {
    post.mockRejectedValueOnce({ response: { data: { error: 'ingest-fail' } } });
    const api = makeApi();
    const r1 = await runThunk(
      ingestCloudFiles,
      { vectorDBId: 'db1', connectionId: 'cn1', items: [] },
      api
    );
    expect(r1.payload).toBe('ingest-fail');

    post.mockRejectedValueOnce(new Error('x'));
    const r2 = await runThunk(
      ingestCloudFiles,
      { vectorDBId: 'db1', connectionId: 'cn1', items: [] },
      api
    );
    expect(r2.payload).toBe('Failed to ingest files');
  });
});

describe('kHubSlice — closeKHubModal thunk', () => {
  it('awaits removeDb then dispatches toggleModal(false)', async () => {
    const api = makeApi();
    await runThunk(closeKHubModal, undefined, api);
    expect(removeDb).toHaveBeenCalledWith('kHubFilesDB');
    const dispatched = api.dispatch.mock.calls.map((c) => c[0]);
    const toggle = dispatched.find((a) => a?.type === 'kHub/toggleModal');
    expect(toggle).toBeTruthy();
    expect(toggle.payload).toBe(false);
  });
});

describe('kHubSlice — extraReducers', () => {
  it('fetchKHubFiles pending/fulfilled/rejected', () => {
    let state = reducer({ isFetchingFiles: false, fetchFilesError: 'old' }, { type: fetchKHubFiles.pending.type });
    expect(state.isFetchingFiles).toBe(true);
    expect(state.fetchFilesError).toBeNull();

    state = reducer(state, { type: fetchKHubFiles.fulfilled.type, payload: [{ id: 'a' }] });
    expect(state.isFetchingFiles).toBe(false);
    expect(state.tableData).toEqual([{ id: 'a' }]);

    state = reducer(state, { type: fetchKHubFiles.rejected.type, payload: 'err' });
    expect(state.isFetchingFiles).toBe(false);
    expect(state.fetchFilesError).toBe('err');
    expect(state.tableData).toEqual([]);
  });

  it('fetchCloudFiles pending/fulfilled/rejected', () => {
    let state = reducer({ isFetchingCloudFiles: false, cloudFiles: [{ id: 'x' }] }, { type: fetchCloudFiles.pending.type });
    expect(state.isFetchingCloudFiles).toBe(true);

    state = reducer(state, { type: fetchCloudFiles.fulfilled.type, payload: [{ id: 'a' }] });
    expect(state.isFetchingCloudFiles).toBe(false);
    expect(state.cloudFiles).toEqual([{ id: 'a' }]);

    state = reducer(state, { type: fetchCloudFiles.rejected.type });
    expect(state.isFetchingCloudFiles).toBe(false);
    expect(state.cloudFiles).toEqual([]);
  });

  it('fetchFileStatuses pending/fulfilled/rejected', () => {
    let state = reducer({ isFetchingFileStatuses: false, fileStatusMap: {} }, { type: fetchFileStatuses.pending.type });
    expect(state.isFetchingFileStatuses).toBe(true);

    state = reducer(state, {
      type: fetchFileStatuses.fulfilled.type,
      payload: { vectorDBId: 'db1', files: [{ id: 'f' }] },
    });
    expect(state.isFetchingFileStatuses).toBe(false);
    expect(state.fileStatusMap.db1).toEqual([{ id: 'f' }]);

    state = reducer(state, { type: fetchFileStatuses.rejected.type });
    expect(state.isFetchingFileStatuses).toBe(false);
  });

  it('ingestCloudFiles.fulfilled clears selectedCloudItems', () => {
    const state = reducer({ selectedCloudItems: [{ id: 'a' }] }, { type: ingestCloudFiles.fulfilled.type });
    expect(state.selectedCloudItems).toEqual([]);
  });

  it('logout resets to initial state', () => {
    const seed = { tableData: [{ id: 'a' }], cloudFiles: [{ id: 'c' }], tabValue: 'manage' };
    const state = reducer(seed, logout());
    expect(state.tableData).toEqual([]);
    expect(state.cloudFiles).toEqual([]);
    expect(state.tabValue).toBe('upload');
  });
});
