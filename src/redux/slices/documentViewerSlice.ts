import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { DocumentViewerState, DocumentFile } from '@/types';

const initialState: DocumentViewerState = {
  isOpen: false,
  originalFile: null,
  convertedData: null,
  zoom: 100,
  currentPage: 1,
};

interface OpenViewerPayload {
  originalFile: DocumentFile;
  convertedData: unknown;
}

const documentViewerSlice = createSlice({
  name: 'documentViewer',
  initialState,
  reducers: {
    openViewer: (state, action: PayloadAction<OpenViewerPayload>) => {
      state.isOpen = true;
      state.originalFile = action.payload.originalFile;
      state.convertedData = action.payload.convertedData;
      state.zoom = 100;
      state.currentPage = 1;
    },
    closeViewer: (state) => {
      state.isOpen = false;
      state.originalFile = null;
      state.convertedData = null;
      state.zoom = 100;
      state.currentPage = 1;
    },
    setZoom: (state, action: PayloadAction<number>) => {
      state.zoom = action.payload;
    },
    setCurrentPage: (state, action: PayloadAction<number>) => {
      state.currentPage = action.payload;
    },
  },
});

export const { openViewer, closeViewer, setZoom, setCurrentPage } = documentViewerSlice.actions;

export default documentViewerSlice.reducer;
