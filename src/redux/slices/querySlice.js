import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  query: '',
  status: 'idle', // 'idle' | 'planning' | 'executing' | 'done' | 'error'
  events: [], // { type, payload }[]
  answer: null,
  error: null,
};

const querySlice = createSlice({
  name: 'query',
  initialState,
  reducers: {
    setQuery(state, action) {
      state.query = action.payload;
    },
    queryStarted(state) {
      state.status = 'planning';
      state.events = [];
      state.answer = null;
      state.error = null;
    },
    eventReceived(state, action) {
      const { type, payload } = action.payload;
      if (type === 'answer_complete') {
        state.answer = payload;
        state.status = 'done';
      } else if (type === 'error') {
        state.error = payload;
        state.status = 'error';
      } else {
        if (type === 'plan_created') state.status = 'executing';
        state.events.push({ type, payload });
      }
    },
    queryReset(state) {
      Object.assign(state, initialState);
    },
  },
});

export const { setQuery, queryStarted, eventReceived, queryReset } = querySlice.actions;
export default querySlice.reducer;
