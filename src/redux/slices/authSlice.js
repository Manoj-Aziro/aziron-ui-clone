import { createSlice } from '@reduxjs/toolkit';

export const initialAuthState = {
  isAuthenticated: false,
  user: null,
  token: null,
  refreshToken: null,
  expiresAt: null,
};

const authSlice = createSlice({
  name: 'auth',
  initialState: initialAuthState,
  reducers: {
    login: (state, action) => {
      const { token, user, refreshToken, expiresAt } = action.payload ?? {};

      state.token = token ?? null;
      state.isAuthenticated = Boolean(token);
      state.user = user ?? null;
      state.refreshToken = refreshToken ?? null;
      state.expiresAt = expiresAt ?? null;
    },
    logout: (state) => {
      state.isAuthenticated = false;
      state.user = null;
      state.token = null;
      state.refreshToken = null;
      state.expiresAt = null;
    },
  },
});

export const { login, logout } = authSlice.actions;
export default authSlice.reducer;
