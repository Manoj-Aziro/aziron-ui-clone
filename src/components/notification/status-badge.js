export function getNotificationStatusBadge(notification) {
  const isCritical = notification?.priority === 'critical' || notification?.type === 'danger';
  const isWarning = notification?.priority === 'high' || notification?.type === 'warning';

  if (isCritical) {
    return { show: true, label: 'CRITICAL' };
  }

  if (isWarning) {
    return { show: true, label: 'WARNING' };
  }

  return { show: false, label: '' };
}
