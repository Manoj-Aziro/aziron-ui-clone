import { createSlice } from '@reduxjs/toolkit';

/**
 * @typedef {Object} DocumentViewerState
 * @property {boolean} isOpen - Whether the viewer is open
 * @property {{ name: string, type: string, data: string, size: number } | null} originalFile - Original file data with name, type, data (base64), and size
 * @property {Object|null} convertedData - JSON document data for preview rendering
 * @property {number} zoom - Current zoom level percentage
 * @property {number} currentPage - Current page number
 */
const initialState = {
  isOpen: false,
  originalFile: null,
  convertedData: null,
  zoom: 100,
  currentPage: 1,
};

const documentViewerSlice = createSlice({
  name: 'documentViewer',
  initialState,
  reducers: {
    openViewer: (state, action) => {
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
    setZoom: (state, action) => {
      state.zoom = action.payload;
    },
    setCurrentPage: (state, action) => {
      state.currentPage = action.payload;
    },
  },
});

export const { openViewer, closeViewer, setZoom, setCurrentPage } = documentViewerSlice.actions;

export default documentViewerSlice.reducer;
