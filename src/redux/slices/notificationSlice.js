import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { MOCK_NOTIFICATIONS } from '@/components/notification/constants';

const initialState = {
  notifications: MOCK_NOTIFICATIONS,
  activeTab: 'all',
  pendingActions: {},
};

// Async thunk — simulates a 1-second network call per action.
// Replace the setTimeout with a real API call when the backend is ready.
export const executeAction = createAsyncThunk(
  'notifications/executeAction',
  async ({ notificationId, actionId }) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return { notificationId, actionId };
  }
);

const pendingKey = (notificationId, actionId) => `${notificationId}:${actionId}`;

const notificationSlice = createSlice({
  name: 'notifications',
  initialState,
  reducers: {
    markAsRead(state, action) {
      const notification = state.notifications.find((n) => n.id === action.payload);
      if (notification) {
        notification.read = true;
      }
    },
    setActiveTab(state, action) {
      state.activeTab = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(executeAction.pending, (state, action) => {
        const { notificationId, actionId } = action.meta.arg;
        state.pendingActions[pendingKey(notificationId, actionId)] = 'loading';
      })
      .addCase(executeAction.fulfilled, (state, action) => {
        const { notificationId, actionId } = action.payload;
        delete state.pendingActions[pendingKey(notificationId, actionId)];
        // Mark notification as read after a successful action
        const notification = state.notifications.find((n) => n.id === notificationId);
        if (notification) notification.read = true;
      })
      .addCase(executeAction.rejected, (state, action) => {
        const { notificationId, actionId } = action.meta.arg;
        state.pendingActions[pendingKey(notificationId, actionId)] = 'error';
      });
  },
});

export const { markAsRead, setActiveTab } = notificationSlice.actions;

// Selectors
export const selectNotifications = (state) => state.notifications.notifications;
export const selectActiveTab = (state) => state.notifications.activeTab;
export const selectUnreadCount = (state) =>
  state.notifications.notifications.filter((n) => !n.read).length;
export const selectTotalCount = (state) => state.notifications.notifications.length;
export const selectPendingActions = (state) => state.notifications.pendingActions;
export const selectFilteredNotifications = (state) => {
  const { notifications, activeTab } = state.notifications;
  if (activeTab === 'all') return notifications;
  return notifications.filter((n) => n.category === activeTab);
};

export default notificationSlice.reducer;
