import { createSlice } from '@reduxjs/toolkit';
import { MOCK_NOTIFICATIONS } from '@/components/notification/constants';

const initialState = {
  notifications: MOCK_NOTIFICATIONS,
  activeTab: 'all',
};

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
    triggerAction(state, action) {
      const { notificationId, actionId } = action.payload;
      console.log(`Action "${actionId}" triggered for notification ${notificationId}`);
    },
  },
});

export const { markAsRead, setActiveTab, triggerAction } = notificationSlice.actions;

// Selectors
export const selectNotifications = (state) => state.notifications.notifications;
export const selectActiveTab = (state) => state.notifications.activeTab;
export const selectUnreadCount = (state) =>
  state.notifications.notifications.filter((n) => !n.read).length;
export const selectTotalCount = (state) => state.notifications.notifications.length;
export const selectFilteredNotifications = (state) => {
  const { notifications, activeTab } = state.notifications;
  if (activeTab === 'all') return notifications;
  return notifications.filter((n) => n.category === activeTab);
};

export default notificationSlice.reducer;
