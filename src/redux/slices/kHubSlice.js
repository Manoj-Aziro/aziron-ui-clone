import { removeDb, formatToDDMMYYYY, initDB } from '@/components/knowledge-hub/utils';
import { DB_NAME, STORE_NAME } from '@/constants';
import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import apiClient from '@/lib/apiClient';
import { FILE_UPLOAD_MODE } from '@/constants/khub-constants';
import { logout } from './authSlice';
const DEFAULT_TAB = 'upload';

const initialState = {
  /**
   * tableData types
   * @type {Array<{name: string, size: number, isChecked: boolean, date: string, idx: number, file: File}>}
   */
  tableData: [],
  isModalOpen: null,
  isInitialPage: false,
  resourcesData: [],
  tabValue: DEFAULT_TAB,
  previousTab: null,
  resource: null,
  fileValidationError: null,
  isLoading: false,
  selectedHubs: [],
  selectionResetToken: 0,
  isFetchingFiles: false,
  fetchFilesError: null,

  // ── Cloud storage (OneDrive) ─────────────────────────────────────────────
  cloudConnections: [],        // AppConnection[] for provider=microsoft
  selectedConnection: null,    // currently chosen AppConnection
  cloudFiles: [],              // cloudstorage.Item[] from listing
  selectedCloudItems: [],      // items selected for ingestion
  isFetchingCloudFiles: false,
  cloudFolderPath: '/',
  cloudFolderItemId: '',
  cloudFolderDriveId: '',      // remote drive ID for shared folder navigation
  cloudFolderHistory: [],      // [{path, itemId, name, driveId}] breadcrumb stack
  cloudLocation: 'my-drive',  // 'my-drive' | 'shared'

  // ── Vectorization status per hub ─────────────────────────────────────────
  // { [vectorDBId]: VectorFileMetadata[] }
  fileStatusMap: {},
  isFetchingFileStatuses: false,

  // ── Document viewer ──────────────────────────────────────────────────────
  viewerFile: null,            // VectorFileMetadata augmented with vector_db_id

};

// ── Async thunks ─────────────────────────────────────────────────────────────

/**
 * Fetches KHub files (collections) from API + IndexedDB — existing thunk, unchanged.
 */
export const fetchKHubFiles = createAsyncThunk(
  'kHub/fetchFiles',
  async ({ resourceId, mode }, { rejectWithValue }) => {
    try {
      if (mode === FILE_UPLOAD_MODE.ADD) {
        return [];
      }

      const [apiResponse, db] = await Promise.all([
        apiClient.get(`/api/v1/vectordb/${resourceId}/collections`),
        initDB(DB_NAME),
      ]);

      const formattedData = apiResponse.data.data.collections.map((e) => ({
        name: e?.name || 'N/A',
        size: e?.metadata?.file_size || null,
        date: formatToDDMMYYYY(e?.created_at) || 'N/A',
        id: e?.id,
        status: e?.files?.[0]?.status,
        isChecked: false,
      }));

      const tx = db.transaction(STORE_NAME, 'readonly');
      const dataFromStore = await tx.objectStore(STORE_NAME).getAll();
      await tx.done;

      const serializedData = dataFromStore.map((e) => ({
        name: e?.name || 'N/A',
        size: e?.size || null,
        date: formatToDDMMYYYY(e?.date) || 'N/A',
        id: e?.id,
        isChecked: false,
      }));

      return [...formattedData, ...serializedData];
    } catch (error) {
      console.error('Failed to fetch KHub files:', error);
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch files');
    }
  }
);

/**
 * Lists files/folders from an OneDrive connection.
 * GET /api/v1/cloud-storage/{connectionId}/files?itemId=&path=&driveId=&location=
 */
export const fetchCloudFiles = createAsyncThunk(
  'kHub/fetchCloudFiles',
  async ({ connectionId, itemId = '', path = '/', driveId = '', location = '' }, { rejectWithValue }) => {
    try {
      const params = new URLSearchParams();
      if (itemId) params.set('itemId', itemId);
      if (path && path !== '/') params.set('path', path);
      if (driveId) params.set('driveId', driveId);
      if (location) params.set('location', location);
      const res = await apiClient.get(
        `/api/v1/cloud-storage/${connectionId}/files?${params.toString()}`
      );
      return res.data.items || [];
    } catch (err) {
      return rejectWithValue(err.response?.data?.error || 'Failed to list OneDrive files');
    }
  }
);

/**
 * Fetches vectorization status for all files in a knowledge hub.
 * GET /api/v1/vectordb/{vectorDBId}/files
 */
export const fetchFileStatuses = createAsyncThunk(
  'kHub/fetchFileStatuses',
  async (vectorDBId, { rejectWithValue }) => {
    try {
      const res = await apiClient.get(`/api/v1/vectordb/${vectorDBId}/files`);
      return { vectorDBId, files: res.data.files || [] };
    } catch (err) {
      return rejectWithValue(err.response?.data?.error || 'Failed to fetch file statuses');
    }
  }
);

/**
 * Sends selected OneDrive files to the knowledge hub for vectorization.
 * POST /api/v1/vectordb/{vectorDBId}/ingest-from-cloud
 */
export const ingestCloudFiles = createAsyncThunk(
  'kHub/ingestCloudFiles',
  async ({ vectorDBId, connectionId, items, config = {} }, { rejectWithValue }) => {
    try {
      const res = await apiClient.post(`/api/v1/vectordb/${vectorDBId}/ingest-from-cloud`, {
        connection_id: connectionId,
        items: items.map((i) => ({
          item_id: i.id,
          name: i.name,
          size: i.size,
          mime_type: i.mime_type || i.mimeType || '',
        })),
        collection_strategy: config.collection_strategy || 'separate',
        embedding_config: {
          provider: config.embedding_provider || 'openai',
          model: config.embedding_model || 'text-embedding-3-small',
          chunk_size: config.chunk_size || 1000,
          chunk_overlap: config.chunk_overlap || 200,
        },
      });
      return res.data;
    } catch (err) {
      return rejectWithValue(err.response?.data?.error || 'Failed to ingest files');
    }
  }
);

/**
 * closeKHubModal
 *
 * Preferred way to close the KHub modal when you need to guarantee the IDB
 * cleanup completes before the modal state is cleared (e.g., in test suites
 * or when the next action immediately re-opens the modal).
 *
 * For the normal UI close path (onOpenChange) the fire-and-forget removeDb
 * call inside the reducer is sufficient.
 */
export const closeKHubModal = createAsyncThunk(
  'kHub/closeModal',
  async (_, { dispatch }) => {
    await removeDb(DB_NAME);
    dispatch(toggleModal(false));
  }
);

// ── Slice ─────────────────────────────────────────────────────────────────────

const kHubSlice = createSlice({
  name: 'kHub',
  initialState,
  reducers: {
    // ── Existing actions ──────────────────────────────────────────────────
    addFilesFromFolders(state, action) {
      // Append incoming entries; deduplicate by id to guard against stale-closure double-dispatch
      const incoming = Array.isArray(action.payload) ? action.payload : [action.payload];
      const existingIds = new Set(state.tableData.map((f) => f.id));
      const newEntries = incoming.filter((f) => !existingIds.has(f.id));
      state.tableData = [...state.tableData, ...newEntries];
    },
    removeTableDataById(state, action) {
      const tableData = state.tableData.filter((obj) => action.payload !== obj.id);
      if (tableData.length === 0) {
        state.tabValue = DEFAULT_TAB;
      }
      state.tableData = tableData;
    },
    toggleCheckbox(state, action) {
      state.tableData = action.payload;
    },
    clearData(state) {
      state.tableData = [];
    },
    toggleModal(state, action) {
      if (!action.payload) {
        state.tableData = [];
        // Side-effect (IDB delete) intentionally kept here as fire-and-forget;
        // use closeKHubModal thunk when you need to await cleanup.
        removeDb(DB_NAME);
        state.resource = null;
        state.fileValidationError = null;
        // Reset cloud state when modal closes
        state.cloudFiles = [];
        state.selectedCloudItems = [];
        state.cloudFolderPath = '/';
        state.cloudFolderItemId = '';
        state.cloudFolderHistory = [];
      }
      state.isModalOpen = action.payload;
    },
    toggleInitialPage(state, action) {
      state.isInitialPage = action.payload;
    },
    setResourcesData(state, action) {
      state.resourcesData = action.payload;
    },
    setTabValue(state, action) {
      state.previousTab = state.tabValue;
      state.tabValue = action.payload;
    },
    setResource(state, action) {
      state.resource = action.payload;
    },
    setFileValidationError(state, action) {
      state.fileValidationError = action.payload;
    },
    setIsLoading(state, action) {
      state.isLoading = action.payload;
    },
    setSelectedHubs(state, action) {
      state.selectedHubs = action.payload || [];
    },
    incrementSelectionResetToken(state) {
      state.selectionResetToken += 1;
    },

    // ── Cloud storage actions ─────────────────────────────────────────────
    setCloudConnections(state, action) {
      state.cloudConnections = action.payload || [];
    },
    setSelectedConnection(state, action) {
      state.selectedConnection = action.payload;
      // Reset file list when connection changes
      state.cloudFiles = [];
      state.selectedCloudItems = [];
      state.cloudFolderPath = '/';
      state.cloudFolderItemId = '';
      state.cloudFolderDriveId = '';
      state.cloudFolderHistory = [];
      state.cloudLocation = 'my-drive';
    },
    setCloudLocation(state, action) {
      state.cloudLocation = action.payload;
      state.cloudFiles = [];
      state.cloudFolderPath = '/';
      state.cloudFolderItemId = '';
      state.cloudFolderDriveId = '';
      state.cloudFolderHistory = [];
    },
    toggleCloudItemSelection(state, action) {
      const item = action.payload;
      const idx = state.selectedCloudItems.findIndex((i) => i.id === item.id);
      if (idx >= 0) {
        state.selectedCloudItems.splice(idx, 1);
      } else {
        state.selectedCloudItems.push(item);
      }
    },
    setAllCloudItemsSelected(state, action) {
      // action.payload: array of all selectable (non-folder) items on current page
      state.selectedCloudItems = action.payload || [];
    },
    clearCloudItems(state) {
      state.selectedCloudItems = [];
    },
    navigateCloudFolder(state, action) {
      const { path, itemId, name, driveId = '' } = action.payload;
      state.cloudFolderHistory.push({
        path: state.cloudFolderPath,
        itemId: state.cloudFolderItemId,
        driveId: state.cloudFolderDriveId,
        name: state.cloudFolderHistory.length === 0 ? 'Home' : name,
      });
      state.cloudFolderPath = path;
      state.cloudFolderItemId = itemId;
      state.cloudFolderDriveId = driveId;
      state.cloudFiles = [];
    },
    navigateCloudFolderBack(state) {
      const prev = state.cloudFolderHistory.pop();
      if (prev) {
        state.cloudFolderPath = prev.path;
        state.cloudFolderItemId = prev.itemId;
        state.cloudFolderDriveId = prev.driveId || '';
        state.cloudFiles = [];
      }
    },
    resetCloudNavigation(state) {
      state.cloudFolderPath = '/';
      state.cloudFolderItemId = '';
      state.cloudFolderHistory = [];
      state.cloudFiles = [];
    },

    // ── File status actions ───────────────────────────────────────────────
    setFileStatusMap(state, action) {
      const { vectorDBId, files } = action.payload;
      state.fileStatusMap[vectorDBId] = files;
    },
    updateFileStatus(state, action) {
      const { vectorDBId, fileId, status } = action.payload;
      const files = state.fileStatusMap[vectorDBId];
      if (files) {
        const file = files.find((f) => f.id === fileId);
        if (file) file.status = status;
      }
    },

    // ── Document viewer actions ───────────────────────────────────────────
    setViewerFile(state, action) {
      state.viewerFile = action.payload;
    },
    clearViewerFile(state) {
      state.viewerFile = null;
    },

  },
  extraReducers: (builder) => {
    // fetchKHubFiles
    builder
      .addCase(fetchKHubFiles.pending, (state) => {
        state.isFetchingFiles = true;
        state.fetchFilesError = null;
      })
      .addCase(fetchKHubFiles.fulfilled, (state, action) => {
        state.isFetchingFiles = false;
        state.tableData = action.payload;
        state.fetchFilesError = null;
      })
      .addCase(fetchKHubFiles.rejected, (state, action) => {
        state.isFetchingFiles = false;
        state.fetchFilesError = action.payload;
        state.tableData = [];
      });

    // fetchCloudFiles
    builder
      .addCase(fetchCloudFiles.pending, (state) => {
        state.isFetchingCloudFiles = true;
      })
      .addCase(fetchCloudFiles.fulfilled, (state, action) => {
        state.isFetchingCloudFiles = false;
        state.cloudFiles = action.payload;
      })
      .addCase(fetchCloudFiles.rejected, (state) => {
        state.isFetchingCloudFiles = false;
        state.cloudFiles = [];
      });

    // fetchFileStatuses
    builder
      .addCase(fetchFileStatuses.pending, (state) => {
        state.isFetchingFileStatuses = true;
      })
      .addCase(fetchFileStatuses.fulfilled, (state, action) => {
        state.isFetchingFileStatuses = false;
        const { vectorDBId, files } = action.payload;
        state.fileStatusMap[vectorDBId] = files;
      })
      .addCase(fetchFileStatuses.rejected, (state) => {
        state.isFetchingFileStatuses = false;
      });

    // ingestCloudFiles — reset cloud selection after successful ingest
    builder.addCase(ingestCloudFiles.fulfilled, (state) => {
      state.selectedCloudItems = [];
    });
    
    // Reset all kHub state on logout so user2 never sees user1's data
    builder.addCase(logout, () => initialState);
    },
});

export const {
  // Existing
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
  // Cloud storage
  setCloudConnections,
  setSelectedConnection,
  setCloudLocation,
  toggleCloudItemSelection,
  setAllCloudItemsSelected,
  clearCloudItems,
  navigateCloudFolder,
  navigateCloudFolderBack,
  resetCloudNavigation,
  // File status
  setFileStatusMap,
  updateFileStatus,
  // Document viewer
  setViewerFile,
  clearViewerFile,
} = kHubSlice.actions;

export default kHubSlice.reducer;
