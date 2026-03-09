import { tabsList } from '@/components/knowledge-hub/comp/tabs-list';
import { removeDb } from '@/components/knowledge-hub/utils';
import { DB_NAME } from '@/constants';
import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  /**
   * tableData types
   * @type {Array<{name: string, size: number, isChecked: boolean, date: string, idx: number, file: File}>}
   */
  tableData: [],
  isModalOpen: false,
  isInitialPage: false,
  resourcesData: [],
  tabValue: tabsList[0].val,
  resource: null,
  fileValidationError: null,
  isLoading: false,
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
        state.tabValue = tabsList[0].val;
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
        state.tabValue = tabsList[0].val;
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
} = kHubSlice.actions;

export default kHubSlice.reducer;
