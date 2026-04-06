import {
  getNotificationVisualType,
  NOTIFICATION_TYPE_STYLES,
} from '@/components/notification/constants';

export function getNotificationStatusBadge(notification) {
  const type = getNotificationVisualType(notification);
  const style = NOTIFICATION_TYPE_STYLES[type] || NOTIFICATION_TYPE_STYLES.info;

  return {
    show: true,
    label: style.label,
    type,
  };
}
