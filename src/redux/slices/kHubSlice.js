import { removeDb } from '@/components/knowledge-hub/utils';
import { DB_NAME } from '@/constants';
import { createSlice } from '@reduxjs/toolkit';

const DEFAULT_TAB = 'upload';

const initialState = {
  /**
   * tableData types
   * @type {Array<{name: string, size: number, isChecked: boolean, date: string, idx: number, file: File}>}
   */
  tableData: [],
  isModalOpen: false,
  isInitialPage: false,
  resourcesData: [],
  tabValue: DEFAULT_TAB,
  resource: null,
  fileValidationError: null,
  isLoading: false,
  selectedHubs: [],
  selectionResetToken: 0,
};

const kHubSlice = createSlice({
  name: 'kHub',
  initialState,
  reducers: {
    addFilesFromFolders(state, action) {
      state.tableData = [...state.tableData, ...action.payload];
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
        state.tabValue = DEFAULT_TAB;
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
