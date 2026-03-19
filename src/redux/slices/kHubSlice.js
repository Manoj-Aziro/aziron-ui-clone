import { removeDb, formatToDDMMYYYY, initDB } from '@/components/knowledge-hub/utils';
import { DB_NAME, STORE_NAME } from '@/constants';
import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import apiClient from '@/lib/apiClient';
import { FILE_UPLOAD_MODE } from '@/constants/khub-constants';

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
  resource: null,
  fileValidationError: null,
  isLoading: false,
  selectedHubs: [],
  selectionResetToken: 0,
  isFetchingFiles: false,
  fetchFilesError: null,
};

/**
 * Async thunk to fetch files from API and IndexedDB
 * Combines server-side collections with local IndexedDB files
 */
export const fetchKHubFiles = createAsyncThunk(
  'kHub/fetchFiles',
  async ({ resourceId, mode }, { dispatch, rejectWithValue }) => {
    try {
      // Skip if in ADD mode
      if (mode === FILE_UPLOAD_MODE.ADD) {
        return [];
      }

      // Fetch API and IndexedDB data in parallel
      const [apiResponse, db] = await Promise.all([
        apiClient.get(`/api/v1/vectordb/${resourceId}/collections`),
        initDB(DB_NAME),
      ]);

      // Format API data
      const formattedData = apiResponse.data.data.collections.map((e) => ({
        name: e?.name || 'N/A',
        size: e?.metadata?.file_size || null,
        date: formatToDDMMYYYY(e?.created_at) || 'N/A',
        id: e?.id,
        status: e?.files?.[0]?.status,
        isChecked: false,
      }));

      // Get IndexedDB data (readonly transaction for better performance)
      const tx = db.transaction(STORE_NAME, 'readonly');
      const dataFromStore = await tx.objectStore(STORE_NAME).getAll();

      // Format IndexedDB data
      const serializedData = dataFromStore.map((e) => ({
        name: e?.name || 'N/A',
        size: e?.size || null,
        date: formatToDDMMYYYY(e?.date) || 'N/A',
        id: e?.id,
        isChecked: false,
      }));

      // Combine and return both datasets
      return [...formattedData, ...serializedData];
    } catch (error) {
      console.error('Failed to fetch KHub files:', error);
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch files');
    }
  }
);

const kHubSlice = createSlice({
  name: 'kHub',
  initialState,
  reducers: {
    addFilesFromFolders(state, action) {
      state.tableData = action.payload;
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
      // reset all the states on close of modal
      if (!action.payload) {
        state.tableData = [];
        removeDb(DB_NAME);
        state.resource = null;
        state.fileValidationError = null;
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
  extraReducers: (builder) => {
    builder
      // Handle fetchKHubFiles pending
      .addCase(fetchKHubFiles.pending, (state) => {
        state.isFetchingFiles = true;
        state.fetchFilesError = null;
      })
      // Handle fetchKHubFiles fulfilled
      .addCase(fetchKHubFiles.fulfilled, (state, action) => {
        state.isFetchingFiles = false;
        state.tableData = action.payload;
        state.fetchFilesError = null;
      })
      // Handle fetchKHubFiles rejected
      .addCase(fetchKHubFiles.rejected, (state, action) => {
        state.isFetchingFiles = false;
        state.fetchFilesError = action.payload;
        state.tableData = [];
      });
  },
  extraReducers: (builder) => {
    builder
      // Handle fetchKHubFiles pending
      .addCase(fetchKHubFiles.pending, (state) => {
        state.isFetchingFiles = true;
        state.fetchFilesError = null;
      })
      // Handle fetchKHubFiles fulfilled
      .addCase(fetchKHubFiles.fulfilled, (state, action) => {
        state.isFetchingFiles = false;
        state.tableData = action.payload;
        state.fetchFilesError = null;
      })
      // Handle fetchKHubFiles rejected
      .addCase(fetchKHubFiles.rejected, (state, action) => {
        state.isFetchingFiles = false;
        state.fetchFilesError = action.payload;
        state.tableData = [];
      });
  },
});

export const {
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
} = kHubSlice.actions;

export default kHubSlice.reducer;
