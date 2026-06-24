import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import * as notificationApi from '@/services/notificationApiService';
import { MOCK_NOTIFICATIONS } from '@/components/notification/constants';
import { syncFlowApprovalFromNotification } from '@/redux/slices/chatSlice';
import {
  clearFlowApprovalActionPending,
  setFlowApprovalActionPending,
  applyExecutionApprovalSync,
} from '@/redux/slices/flowExecutionSlice';
import { watchExecutionConversationStream } from '@/redux/thunks/flowChatThunk';

// Initialize with mock data in development mode if VITE_ENABLE_MOCK_NOTIFICATIONS is set
const shouldUseMockData =
  import.meta.env.DEV && import.meta.env.VITE_ENABLE_MOCK_NOTIFICATIONS === 'true';

const hasReadMarker = (notification = {}) => {
  if (typeof notification?.is_read === 'boolean') {
    return notification.is_read;
  }

  return Boolean(notification?.read_at || notification?.readAt);
};

const isNotificationUnread = (notification) => {
  return !hasReadMarker(notification);
};

const getNotificationTimestamp = (notification = {}) => {
  const value =
    notification.updated_at ||
    notification.updatedAt ||
    notification.created_at ||
    notification.createdAt ||
    notification.read_at ||
    notification.readAt ||
    0;

  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
};

const countUnreadNotifications = (notifications = []) => {
  return notifications.reduce((count, notification) => {
    return count + (isNotificationUnread(notification) ? 1 : 0);
  }, 0);
};

const mergeNotifications = (currentNotifications = [], incomingNotifications = []) => {
  const notificationsById = new Map();

  currentNotifications.forEach((notification) => {
    notificationsById.set(notification.id, notification);
  });

  incomingNotifications.forEach((notification) => {
    const existing = notificationsById.get(notification.id) || {};
    notificationsById.set(notification.id, {
      ...existing,
      ...notification,
    });
  });

  return Array.from(notificationsById.values()).sort(
    (left, right) => getNotificationTimestamp(right) - getNotificationTimestamp(left)
  );
};

const hasActiveFilters = (params = {}) => {
  return Boolean(params?.category || params?.type || params?.status);
};

const normalizeAction = (action = {}) => {
  return {
    label: action.label || '',
    action_type: action.action_type || '',
    action_payload: action.action_payload || {},
  };
};

const normalizeNotification = (notification = {}) => {
  const readAt = notification.read_at || notification.readAt || null;
  const isRead = hasReadMarker(notification);

  return {
    ...notification,
    message: notification.message || notification.title || '',
    priority: notification.priority || 'medium',
    category: notification.category || 'all',
    type: notification.type || 'info',
    status: notification.status || 'unread',
    read_at: readAt,
    is_read: isRead,
    actions: Array.isArray(notification.actions)
      ? notification.actions.map((action) => normalizeAction(action))
      : [],
  };
};

const initialState = {
  notifications: shouldUseMockData ? MOCK_NOTIFICATIONS.slice(0, 5).map(normalizeNotification) : [],
  unreadCount: shouldUseMockData
    ? MOCK_NOTIFICATIONS.filter((n) => isNotificationUnread(n)).length
    : 0,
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
  async (
    { limit = 20, offset = 0, category = '', type = '', status = '' } = {},
    { rejectWithValue }
  ) => {
    try {
      const params = {
        limit,
        offset,
      };
      if (category) params.category = category;
      if (type) params.type = type;
      if (status) params.status = status;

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
      return result.unread_count || 0;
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
const matchesActiveFlowApproval = (getState, executionId, nodeId) => {
  const awaitingApproval = getState()?.flowExecution?.awaitingApproval;
  if (!awaitingApproval) return false;
  return (
    String(awaitingApproval.executionId || '').trim() === String(executionId || '').trim() &&
    String(awaitingApproval.nodeId || '').trim() === String(nodeId || '').trim()
  );
};

export const executeAction = createAsyncThunk(
  'notifications/executeAction',
  async ({ notificationId, actionType, payload }, { dispatch, getState, rejectWithValue }) => {
    const normalizedActionType = String(actionType || '').trim();
    const executionId = payload?.execution_id || payload?.executionId || null;
    const nodeId = payload?.node_id || payload?.nodeId || null;
    const isFlowApprovalAction =
      (normalizedActionType === 'approve_flow' || normalizedActionType === 'reject_flow') &&
      matchesActiveFlowApproval(getState, executionId, nodeId);

    if (isFlowApprovalAction) {
      dispatch(
        setFlowApprovalActionPending({
          executionId,
          nodeId,
          actionType: normalizedActionType,
          source: 'notification',
          notificationId,
        })
      );
    }

    try {
      const result = await notificationApi.takeAction(notificationId, actionType, payload);

      if (isFlowApprovalAction) {
        const approvalPayload = {
          executionId,
          nodeId,
          actionType: normalizedActionType,
          notificationId,
        };
        // chat slice pushes the approval message; flowExecution slice updates the
        // execution graph (node Completed, clears awaiting/pending, resolved).
        dispatch(syncFlowApprovalFromNotification(approvalPayload));
        dispatch(applyExecutionApprovalSync(approvalPayload));
        const streamWatchPromise = dispatch(
          watchExecutionConversationStream({
            agentId: getState()?.chat?.activeAgentId || '',
            executionId,
          })
        );
        streamWatchPromise.catch(() => {});
      }

      return { notificationId, actionType, result, executionId, nodeId, isFlowApprovalAction };
    } catch (error) {
      if (isFlowApprovalAction) {
        dispatch(
          clearFlowApprovalActionPending({
            executionId,
            nodeId,
          })
        );
      }

      console.error('[Notifications] Execute action error:', error);
      const errorMessage =
        error?.response?.data?.message || error?.message || 'Failed to execute action';
      return rejectWithValue(errorMessage);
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

const pendingKey = (notificationId, actionType) => `${notificationId}:${actionType}`;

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
      const notification = normalizeNotification(action.payload);
      const alreadyExists = state.notifications.some((item) => item.id === notification.id);

      state.notifications = mergeNotifications(state.notifications, [notification]);
      if (!alreadyExists) {
        state.totalCount = Math.max((state.totalCount || 0) + 1, state.notifications.length);
      }
      state.unreadCount = countUnreadNotifications(state.notifications);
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
        const notifications = Array.isArray(action.payload?.notifications)
          ? action.payload.notifications.map((notification) => normalizeNotification(notification))
          : [];
        const total = action.payload?.total ?? notifications.length;
        const requestParams = action.meta.arg || {};
        const offset = requestParams?.offset || 0;
        const filteredRequest = hasActiveFilters(requestParams);

        state.notifications = mergeNotifications(state.notifications, notifications);
        state.unreadCount = countUnreadNotifications(state.notifications);

        if (!filteredRequest) {
          state.totalCount = Math.max(total, state.notifications.length);
          state.hasMore = notifications.length + offset < total;
        } else {
          state.totalCount = Math.max(state.totalCount || 0, state.notifications.length);
          state.hasMore = state.hasMore || notifications.length + offset < total;
        }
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
      const notificationId = action.payload?.id || action.meta.arg;
      const notification = state.notifications.find((n) => n.id === notificationId);

      if (notification && isNotificationUnread(notification)) {
        notification.read_at = action.payload?.read_at || new Date().toISOString();
        notification.is_read = true;
        state.unreadCount = Math.max(0, state.unreadCount - 1);
      }
    });

    // Mark all as read
    builder.addCase(markAllRead.fulfilled, (state) => {
      state.notifications.forEach((n) => {
        n.read_at = n.read_at || new Date().toISOString();
        n.is_read = true;
      });
      state.unreadCount = 0;
    });

    // Execute action
    builder
      .addCase(executeAction.pending, (state, action) => {
        const { notificationId, actionType } = action.meta.arg;
        state.pendingActions[pendingKey(notificationId, actionType)] = 'loading';
      })
      .addCase(executeAction.fulfilled, (state, action) => {
        const { notificationId, actionType, result } = action.payload;
        delete state.pendingActions[pendingKey(notificationId, actionType)];

        const notification = state.notifications.find((n) => n.id === notificationId);

        if (notification && isNotificationUnread(notification)) {
          const nextActionStatus =
            result?.action_status ||
            result?.notification_status ||
            (actionType === 'snooze'
              ? 'snoozed'
              : actionType === 'dismiss'
                ? 'dismissed'
                : 'actioned');

          notification.status = nextActionStatus;
          notification.read_at = result?.read_at || new Date().toISOString();
          notification.is_read = true;
          state.unreadCount = Math.max(0, state.unreadCount - 1);
        } else if (notification) {
          const nextActionStatus =
            result?.action_status ||
            result?.notification_status ||
            (actionType === 'snooze'
              ? 'snoozed'
              : actionType === 'dismiss'
                ? 'dismissed'
                : 'actioned');

          notification.status = nextActionStatus;
          notification.read_at =
            notification.read_at || result?.read_at || new Date().toISOString();
          notification.is_read = true;
        }
      })
      .addCase(executeAction.rejected, (state, action) => {
        const { notificationId, actionType } = action.meta.arg;
        state.pendingActions[pendingKey(notificationId, actionType)] = 'error';
        state.error = action.payload;
      });

    // Dismiss notification
    builder.addCase(dismissNotification.fulfilled, (state, action) => {
      const notificationId =
        action.payload?.notificationId || action.payload?.id || action.meta.arg;
      const index = state.notifications.findIndex((n) => n.id === notificationId);

      if (index !== -1) {
        const notification = state.notifications[index];

        if (isNotificationUnread(notification)) {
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
  if (activeTab === 'approvals') {
    return notifications.filter((n) => n.category === 'approvals' || n.type === 'approval');
  }
  if (activeTab === 'security') return notifications.filter((n) => n.category === 'security');
  return notifications;
};

export default notificationSlice.reducer;
