import { describe, it, expect, vi, beforeEach } from 'vitest';

import reducer, {
  addFilesFromFolders,
  clearData,
  fetchKHubFiles,
  incrementSelectionResetToken,
  removeTableDataById,
  setFileValidationError,
  setIsLoading,
  setResource,
  setResourcesData,
  setSelectedHubs,
  setTabValue,
  toggleCheckbox,
  toggleInitialPage,
  toggleModal,
} from '../kHubSlice';

vi.mock('@/components/knowledge-hub/utils', () => ({
  removeDb: vi.fn(),
  formatToDDMMYYYY: vi.fn((v) => `fmt-${v}`),
  initDB: vi.fn(),
}));

vi.mock('@/constants', () => ({
  DB_NAME: 'test-db',
  STORE_NAME: 'test-store',
}));

vi.mock('@/constants/khub-constants', () => ({
  FILE_UPLOAD_MODE: {
    ADD: 'ADD',
    REPLACE: 'REPLACE',
  },
}));

vi.mock('@/lib/apiClient', () => ({
  default: {
    get: vi.fn(),
  },
}));

import apiClient from '@/lib/apiClient';
import { initDB, removeDb } from '@/components/knowledge-hub/utils';

const pending = fetchKHubFiles.pending('req-1', { resourceId: 'r1', mode: 'REPLACE' });
const fulfilled = fetchKHubFiles.fulfilled([{ id: 'x1' }], 'req-1', {
  resourceId: 'r1',
  mode: 'REPLACE',
});
const rejected = fetchKHubFiles.rejected(
  new Error('boom'),
  'req-1',
  {
    resourceId: 'r1',
    mode: 'REPLACE',
  },
  'failed'
);

describe('kHubSlice', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('handles basic reducers and tab reset when deleting final row', () => {
    let state = reducer(undefined, { type: '@@init' });

    state = reducer(
      state,
      addFilesFromFolders([
        { id: '1', name: 'a' },
        { id: '2', name: 'b' },
      ])
    );
    expect(state.tableData).toHaveLength(2);

    state = reducer(state, setTabValue('history'));
    state = reducer(state, removeTableDataById('1'));
    expect(state.tableData.map((f) => f.id)).toEqual(['2']);
    expect(state.tabValue).toBe('history');

    state = reducer(state, removeTableDataById('2'));
    expect(state.tableData).toEqual([]);
    expect(state.tabValue).toBe('upload');

    state = reducer(state, toggleCheckbox([{ id: '9', isChecked: true }]));
    expect(state.tableData).toEqual([{ id: '9', isChecked: true }]);

    state = reducer(state, clearData());
    expect(state.tableData).toEqual([]);
  });

  it('handles modal close reset branch and modal open branch', () => {
    let state = reducer(undefined, { type: '@@init' });
    state = reducer(state, addFilesFromFolders([{ id: '1' }]));
    state = reducer(state, setResource({ id: 'res-1' }));
    state = reducer(state, setFileValidationError('bad file'));

    state = reducer(state, toggleModal(false));
    expect(removeDb).toHaveBeenCalledWith('test-db');
    expect(state.isModalOpen).toBe(false);
    expect(state.tableData).toEqual([]);
    expect(state.resource).toBeNull();
    expect(state.fileValidationError).toBeNull();

    state = reducer(state, toggleModal(true));
    expect(state.isModalOpen).toBe(true);
  });

  it('handles remaining field reducers', () => {
    let state = reducer(undefined, { type: '@@init' });

    state = reducer(state, toggleInitialPage(true));
    state = reducer(state, setResourcesData([{ id: 'r1' }]));
    state = reducer(state, setResource({ id: 'res' }));
    state = reducer(state, setFileValidationError('x'));
    state = reducer(state, setIsLoading(true));
    state = reducer(state, setSelectedHubs(['hub-1']));
    state = reducer(state, incrementSelectionResetToken());
    state = reducer(state, setSelectedHubs());

    expect(state.isInitialPage).toBe(true);
    expect(state.resourcesData).toEqual([{ id: 'r1' }]);
    expect(state.resource).toEqual({ id: 'res' });
    expect(state.fileValidationError).toBe('x');
    expect(state.isLoading).toBe(true);
    expect(state.selectedHubs).toEqual([]);
    expect(state.selectionResetToken).toBe(1);
  });

  it('handles fetchKHubFiles pending/fulfilled/rejected reducers', () => {
    let state = reducer(undefined, pending);
    expect(state.isFetchingFiles).toBe(true);
    expect(state.fetchFilesError).toBeNull();

    state = reducer(state, fulfilled);
    expect(state.isFetchingFiles).toBe(false);
    expect(state.tableData).toEqual([{ id: 'x1' }]);

    state = reducer(state, rejected);
    expect(state.isFetchingFiles).toBe(false);
    expect(state.fetchFilesError).toBe('failed');
    expect(state.tableData).toEqual([]);
  });

  it('fetchKHubFiles returns empty data immediately in ADD mode', async () => {
    const action = await fetchKHubFiles({ resourceId: 'r-1', mode: 'ADD' })(
      vi.fn(),
      vi.fn(),
      undefined
    );

    expect(action.type).toBe('kHub/fetchFiles/fulfilled');
    expect(action.payload).toEqual([]);
    expect(apiClient.get).not.toHaveBeenCalled();
    expect(initDB).not.toHaveBeenCalled();
  });

  it('fetchKHubFiles combines API and IndexedDB files in non-ADD mode', async () => {
    apiClient.get.mockResolvedValue({
      data: {
        data: {
          collections: [
            {
              id: 'api-1',
              name: 'server.pdf',
              created_at: '2026-01-10',
              metadata: { file_size: 123 },
              files: [{ status: 'completed' }],
            },
          ],
        },
      },
    });

    const getAll = vi
      .fn()
      .mockResolvedValue([{ id: 'db-1', name: 'local.txt', size: 55, date: '2026-01-11' }]);

    initDB.mockResolvedValue({
      transaction: vi.fn(() => ({
        objectStore: vi.fn(() => ({ getAll })),
        done: Promise.resolve(),
      })),
    });

    const action = await fetchKHubFiles({ resourceId: 'resource-7', mode: 'REPLACE' })(
      vi.fn(),
      vi.fn(),
      undefined
    );

    expect(action.type).toBe('kHub/fetchFiles/fulfilled');
    expect(apiClient.get).toHaveBeenCalledWith('/api/v1/vectordb/resource-7/collections');
    expect(action.payload).toEqual([
      {
        id: 'api-1',
        name: 'server.pdf',
        size: 123,
        date: 'fmt-2026-01-10',
        status: 'completed',
        isChecked: false,
      },
      {
        id: 'db-1',
        name: 'local.txt',
        size: 55,
        date: 'fmt-2026-01-11',
        isChecked: false,
      },
    ]);
  });

  it('fetchKHubFiles rejects with API message on failure', async () => {
    apiClient.get.mockRejectedValue({
      response: {
        data: {
          message: 'collections failed',
        },
      },
    });

    const action = await fetchKHubFiles({ resourceId: 'resource-9', mode: 'REPLACE' })(
      vi.fn(),
      vi.fn(),
      undefined
    );

    expect(action.type).toBe('kHub/fetchFiles/rejected');
    expect(action.payload).toBe('collections failed');
  });
});
