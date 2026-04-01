import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import * as notificationApi from '@/services/notificationApiService';
import { MOCK_NOTIFICATIONS } from '@/components/notification/constants';

// Initialize with mock data in development mode if VITE_ENABLE_MOCK_NOTIFICATIONS is set
const shouldUseMockData =
  import.meta.env.DEV && import.meta.env.VITE_ENABLE_MOCK_NOTIFICATIONS === 'true';

const initialState = {
  notifications: shouldUseMockData ? MOCK_NOTIFICATIONS.slice(0, 5) : [],
  unreadCount: shouldUseMockData ? MOCK_NOTIFICATIONS.filter((n) => !n.read).length : 0,
  activeTab: 'all',
  currentPage: 1,
  hasMore: true,
  limit: 20,
  totalCount: shouldUseMockData ? MOCK_NOTIFICATIONS.length : 0,
  sseConnected: false,
  loading: false,
  error: null,
  pendingActions: {},
};

/**
 * Fetch notifications with optional filtering and pagination
 */
export const fetchNotifications = createAsyncThunk(
  'notifications/fetchNotifications',
  async ({ limit = 20, offset = 0, category = '', type = '' } = {}, { rejectWithValue }) => {
    try {
      const params = {
        limit,
        offset,
      };
      if (category) params.category = category;
      if (type) params.type = type;

      const result = await notificationApi.getNotifications(params);
      return result;
    } catch (error) {
      console.error('[Notifications] Fetch error:', error);
      return rejectWithValue(error.message || 'Failed to fetch notifications');
    }
  }
);

/**
 * Fetch unread notification count
 */
export const fetchUnreadCount = createAsyncThunk(
  'notifications/fetchUnreadCount',
  async (_, { rejectWithValue }) => {
    try {
      const result = await notificationApi.getUnreadCount();
      return result.unread_count || result.count || 0;
    } catch (error) {
      console.error('[Notifications] Fetch unread count error:', error);
      return rejectWithValue(error.message || 'Failed to fetch unread count');
    }
  }
);

/**
 * Mark a single notification as read
 */
export const markNotificationRead = createAsyncThunk(
  'notifications/markNotificationRead',
  async (notificationId, { rejectWithValue }) => {
    try {
      const result = await notificationApi.markRead(notificationId);
      return result;
    } catch (error) {
      console.error('[Notifications] Mark read error:', error);
      return rejectWithValue(error.message || 'Failed to mark notification as read');
    }
  }
);

/**
 * Mark all notifications as read
 */
export const markAllRead = createAsyncThunk(
  'notifications/markAllRead',
  async (_, { rejectWithValue }) => {
    try {
      const result = await notificationApi.markAllRead();
      return result;
    } catch (error) {
      console.error('[Notifications] Mark all read error:', error);
      return rejectWithValue(error.message || 'Failed to mark all as read');
    }
  }
);

/**
 * Execute an action on a notification (approve, reject, snooze, etc.)
 */
export const executeAction = createAsyncThunk(
  'notifications/executeAction',
  async ({ notificationId, actionId, actionType, payload }, { rejectWithValue }) => {
    try {
      const result = await notificationApi.takeAction(
        notificationId,
        actionType || actionId,
        payload
      );
      return { notificationId, actionId, result };
    } catch (error) {
      console.error('[Notifications] Execute action error:', error);
      return rejectWithValue(error.message || 'Failed to execute action');
    }
  }
);

/**
 * Dismiss a notification
 */
export const dismissNotification = createAsyncThunk(
  'notifications/dismissNotification',
  async (notificationId, { rejectWithValue }) => {
    try {
      const result = await notificationApi.dismissNotification(notificationId);
      return { notificationId, result };
    } catch (error) {
      console.error('[Notifications] Dismiss error:', error);
      return rejectWithValue(error.message || 'Failed to dismiss notification');
    }
  }
);

const pendingKey = (notificationId, actionId) => `${notificationId}:${actionId}`;

const notificationSlice = createSlice({
  name: 'notifications',
  initialState,
  reducers: {
    setActiveTab(state, action) {
      state.activeTab = action.payload;
    },
    /**
     * Reducer called by SSE hook when a new notification arrives
     * Optimistically prepends to list and increments unread count
     */
    sseNotificationReceived(state, action) {
      const notification = action.payload;
      // Prepend new notification to the list
      state.notifications.unshift(notification);
      state.totalCount = (state.totalCount || 0) + 1;
      // Increment unread count if notification is unread
      if (!notification.read) {
        state.unreadCount += 1;
      }
    },
    /**
     * Set SSE connection status
     */
    setSseConnected(state, action) {
      state.sseConnected = action.payload;
    },
  },
  extraReducers: (builder) => {
    // Fetch notifications
    builder
      .addCase(fetchNotifications.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchNotifications.fulfilled, (state, action) => {
        state.loading = false;
        const { notifications, total_count } = action.payload;
        state.notifications = notifications || [];
        state.totalCount = total_count || 0;
        state.hasMore = (notifications || []).length >= state.limit;
      })
      .addCase(fetchNotifications.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      });

    // Fetch unread count
    builder
      .addCase(fetchUnreadCount.fulfilled, (state, action) => {
        state.unreadCount = action.payload || 0;
      })
      .addCase(fetchUnreadCount.rejected, (_state) => {
        // Don't clear unread count on error; keep last known value
      });

    // Mark notification as read
    builder.addCase(markNotificationRead.fulfilled, (state, action) => {
      const notification = state.notifications.find((n) => n.id === action.payload.id);
      if (notification && !notification.read) {
        notification.read = true;
        state.unreadCount = Math.max(0, state.unreadCount - 1);
      }
    });

    // Mark all as read
    builder.addCase(markAllRead.fulfilled, (state) => {
      state.notifications.forEach((n) => {
        n.read = true;
      });
      state.unreadCount = 0;
    });

    // Execute action
    builder
      .addCase(executeAction.pending, (state, action) => {
        const { notificationId, actionId } = action.meta.arg;
        state.pendingActions[pendingKey(notificationId, actionId)] = 'loading';
      })
      .addCase(executeAction.fulfilled, (state, action) => {
        const { notificationId, actionId } = action.payload;
        delete state.pendingActions[pendingKey(notificationId, actionId)];
        // Mark notification as read/actioned after successful action
        const notification = state.notifications.find((n) => n.id === notificationId);
        if (notification && !notification.read) {
          notification.read = true;
          notification.status = 'actioned';
          state.unreadCount = Math.max(0, state.unreadCount - 1);
        }
      })
      .addCase(executeAction.rejected, (state, action) => {
        const { notificationId, actionId } = action.meta.arg;
        state.pendingActions[pendingKey(notificationId, actionId)] = 'error';
        state.error = action.payload;
      });

    // Dismiss notification
    builder.addCase(dismissNotification.fulfilled, (state, action) => {
      const { notificationId } = action.payload;
      const index = state.notifications.findIndex((n) => n.id === notificationId);
      if (index !== -1) {
        const notification = state.notifications[index];
        if (!notification.read) {
          state.unreadCount = Math.max(0, state.unreadCount - 1);
        }
        state.notifications.splice(index, 1);
        state.totalCount = Math.max(0, state.totalCount - 1);
      }
    });
  },
});

export const { setActiveTab, sseNotificationReceived, setSseConnected } = notificationSlice.actions;

// Selectors
export const selectNotifications = (state) => state.notifications.notifications;
export const selectActiveTab = (state) => state.notifications.activeTab;
export const selectUnreadCount = (state) => state.notifications.unreadCount;
export const selectTotalCount = (state) => state.notifications.totalCount;
export const selectSseConnected = (state) => state.notifications.sseConnected;
export const selectPendingActions = (state) => state.notifications.pendingActions;
export const selectLoading = (state) => state.notifications.loading;
export const selectError = (state) => state.notifications.error;

export const selectFilteredNotifications = (state) => {
  const { notifications, activeTab } = state.notifications;
  if (activeTab === 'all') return notifications;
  if (activeTab === 'approvals') return notifications.filter((n) => n.type === 'approval');
  if (activeTab === 'security') return notifications.filter((n) => n.category === 'security');
  return notifications;
};

export default notificationSlice.reducer;
