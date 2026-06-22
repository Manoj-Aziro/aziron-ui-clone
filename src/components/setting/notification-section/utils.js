import {
  getNotificationDisplayTag,
  getNotificationVisualType,
  NOTIFICATION_GROUP_ORDER,
  NOTIFICATION_TYPE_STYLES,
} from '@/components/notification/constants';

export const isUnreadNotification = (notification = {}) => {
  if (typeof notification?.is_read === 'boolean') {
    return !notification.is_read;
  }

  return !(notification?.read_at || notification?.readAt);
};

export const isPersistentNotification = (notification = {}) => {
  return Boolean(
    notification?.persistent ||
    notification?.status === 'pending' ||
    notification?.status === 'snoozed'
  );
};

export const applyNotificationTab = (items, tab) => {
  if (tab === 'all') return items;

  if (tab === 'approvals') {
    return items.filter(
      (notification) =>
        notification?.category === 'approval' ||
        notification?.category === 'approvals' ||
        notification?.type === 'approval'
    );
  }

  if (tab === 'security') {
    return items.filter(
      (notification) => notification?.category === 'security' || notification?.type === 'security'
    );
  }

  if (tab === 'unread') {
    return items.filter((notification) => isUnreadNotification(notification));
  }

  return items;
};

export const applyNotificationFilters = (items, filters) => {
  let filteredItems = items;

  if (filters.types.length > 0) {
    filteredItems = filteredItems.filter((notification) =>
      filters.types.includes(getNotificationVisualType(notification))
    );
  }

  if (filters.tags.length > 0) {
    filteredItems = filteredItems.filter((notification) => {
      const notificationTags = getNotificationDisplayTag(notification);
      return notificationTags.some((tag) => filters.tags.includes(tag));
    });
  }

  if (filters.statuses.length > 0) {
    filteredItems = filteredItems.filter((notification) => {
      const isUnread = isUnreadNotification(notification);
      const isPersistent = isPersistentNotification(notification);

      if (filters.statuses.includes('unread') && isUnread) return true;
      if (filters.statuses.includes('read') && !isUnread) return true;
      if (filters.statuses.includes('persistent') && isPersistent) return true;

      return false;
    });
  }

  return filteredItems;
};

export const countActiveFilters = (filters) =>
  filters.types.length + filters.tags.length + filters.statuses.length;

export const getUnreadCountForTab = (notifications, tabId) => {
  return applyNotificationTab(notifications, tabId).filter((notification) =>
    isUnreadNotification(notification)
  ).length;
};

export const getNotificationTypeOptions = (notifications) => {
  const visibleTypes = new Set(
    notifications.map((notification) => getNotificationVisualType(notification))
  );

  return NOTIFICATION_GROUP_ORDER.filter((type) => visibleTypes.has(type)).map((type) => ({
    value: type,
    label: (NOTIFICATION_TYPE_STYLES[type] || NOTIFICATION_TYPE_STYLES.info).label,
    color: (NOTIFICATION_TYPE_STYLES[type] || NOTIFICATION_TYPE_STYLES.info).accent,
  }));
};

export const getNotificationTagOptions = (notifications) => {
  return [
    ...new Set(notifications.flatMap((notification) => getNotificationDisplayTag(notification))),
  ]
    .sort((left, right) => left.localeCompare(right))
    .map((tag) => {
      const sampleNotification = notifications.find((notification) =>
        getNotificationDisplayTag(notification).includes(tag)
      );
      const type = getNotificationVisualType(sampleNotification);
      const styles = NOTIFICATION_TYPE_STYLES[type] || NOTIFICATION_TYPE_STYLES.info;

      return {
        tag,
        color: styles.accent,
      };
    });
};
