import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  previewData: null,
  selectedFiles: [],
};

const documentPreviewSlice = createSlice({
  name: 'documentPreview',
  initialState,
  reducers: {
    openDocumentPreview(state, action) {
      state.previewData = action.payload ?? null;
    },
    closeDocumentPreview(state) {
      state.previewData = null;
    },
    setPreviewData(state, action) {
      state.previewData = action.payload ?? null;
    },
    setSelectedFiles(state, action) {
      state.selectedFiles = Array.isArray(action.payload) ? action.payload : [];
    },
    clearSelectedFiles(state) {
      state.selectedFiles = [];
    },
  },
});

export const {
  openDocumentPreview,
  closeDocumentPreview,
  setPreviewData,
  setSelectedFiles,
  clearSelectedFiles,
} = documentPreviewSlice.actions;

export const selectDocumentPreviewState = (state) =>
  state.documentPreview ?? initialState;
export const selectPreviewData = (state) => selectDocumentPreviewState(state).previewData;
export const selectPreviewSelectedFiles = (state) =>
  selectDocumentPreviewState(state).selectedFiles;

export default documentPreviewSlice.reducer;
