import apiClient from '@/lib/apiClient';

const BASE_PATH = '/api/v1/notifications';

/**
 * Fetch paginated list of notifications with optional filtering
 * @param {Object} params - Query parameters
 * @param {string} [params.category] - Filter by category (all, approvals, security)
 * @param {string} [params.type] - Filter by type (approval, security, agent_event, flow_event, custom)
 * @param {number} [params.limit] - Number of items per page (default: 20)
 * @param {number} [params.offset] - Pagination offset (default: 0)
 * @returns {Promise<Object>} { notifications, total }
 */
export const getNotifications = (params = {}) => {
  return apiClient.get(BASE_PATH, { params }).then((r) => r.data);
};

/**
 * Get count of unread notifications for bell badge
 * @returns {Promise<Object>} { unread_count }
 */
export const getUnreadCount = () => {
  return apiClient.get(`${BASE_PATH}/unread-count`).then((r) => r.data);
};

/**
 * Mark a single notification as read
 * @param {string} id - Notification ID
 * @returns {Promise<Object>} { status, id, notification_status }
 */
export const markRead = (id) => {
  return apiClient.post(`${BASE_PATH}/${id}/read`).then((r) => r.data);
};

/**
 * Mark all notifications as read for authenticated user
 * @returns {Promise<Object>} { status, marked_all, notification_status }
 */
export const markAllRead = () => {
  return apiClient.post(`${BASE_PATH}/read-all`).then((r) => r.data);
};

/**
 * Execute an action on a notification (approve, reject, snooze, etc.)
 * @param {string} id - Notification ID
 * @param {string} actionType - Action type (approve_flow, reject_flow, snooze, dismiss, rotate_vault, external_url)
 * @param {Object} [payload] - Action-specific payload
 * @returns {Promise<Object>} { status, id, action_executed, notification_status }
 */
export const takeAction = (id, actionType, payload = {}) => {
  return apiClient
    .post(`${BASE_PATH}/${id}/action`, {
      action_type: actionType,
      payload,
    })
    .then((r) => r.data);
};

/**
 * Delete/dismiss a notification
 * @param {string} id - Notification ID
 * @returns {Promise<Object>} { status, id }
 */
export const dismissNotification = (id) => {
  return apiClient.delete(`${BASE_PATH}/${id}`).then((r) => r.data);
};

/**
 * Get SSE stream URL for real-time notifications
 * The frontend now connects through authenticated fetch-based SSE so
 * bearer tokens do not need to be embedded in the URL.
 * @returns {string} Event source URL
 */
export const getNotificationStreamUrl = () => {
  return `${BASE_PATH}/stream`;
};
