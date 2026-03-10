import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  toolsCat: {},
};

const createAgentSlice = createSlice({
  name: 'createAgent',
  initialState,
  reducers: {
    setToolsCat(state, action) {
      const newToolsCat = { ...state.toolsCat, ...action.payload };

      state.toolsCat = newToolsCat;
    },
    delToolsCat(state, action) {
      delete state.toolsCat[action.payload];

      state.toolsCat = { ...state.toolsCat };
    },
  },
});

export const { setToolsCat, delToolsCat } = createAgentSlice.actions;

export default createAgentSlice.reducer;
