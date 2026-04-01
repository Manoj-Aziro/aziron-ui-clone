import { NOTIFICATION_ICONS, NOTIFICATION_TYPE_STYLES } from '@/components/notification/constants';
import { NotificationActions } from '@/components/notification/actions';
import { markNotificationRead } from '@/redux/slices/notificationSlice';
import { useAppDispatch } from '@/hooks/useRedux';
import { cn } from '@/lib/utils';
import { formatNotificationTime } from '@/components/notification/time-formatter';

export function NotificationItem({ notification }) {
  const dispatch = useAppDispatch();

  // Map backend fields to component fields
  // Backend: category, type, priority, message, created_at
  // Component: type as icon/styling, priority/category for badge
  const displayType = notification.category || notification.type || 'info';
  const Icon = NOTIFICATION_ICONS[displayType];
  const styles = NOTIFICATION_TYPE_STYLES[displayType];

  // Show priority badge for high/critical
  const showStatusBadge =
    notification.priority === 'critical' ||
    notification.priority === 'high' ||
    notification.type === 'danger' ||
    notification.type === 'warning';

  const statusLabel =
    notification.priority === 'critical'
      ? 'CRITICAL'
      : notification.priority === 'high'
        ? 'WARNING'
        : notification.type === 'danger'
          ? 'CRITICAL'
          : 'WARNING';

  const handleClick = () => {
    if (!notification.read) {
      dispatch(markNotificationRead(notification.id));
    }
  };

  return (
    <div
      onClick={handleClick}
      className={cn(
        'border-b border-border px-4 py-4 transition-colors cursor-pointer',
        notification.read ? 'bg-card' : 'bg-muted/20',
        'hover:bg-muted/30'
      )}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleClick();
        }
      }}
      aria-label={`${notification.title}. ${notification.read ? 'Read' : 'Unread'}`}
    >
      <div className="flex items-start gap-[9px]">
        <div
          className={cn(
            'size-11 rounded-lg border flex items-center justify-center shrink-0',
            styles.iconWrap
          )}
        >
          <Icon className={cn('size-4', styles.icon)} />
        </div>

        <div className="min-w-0 flex-1 space-y-[9px]">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-[9px]">
              <p
                className={cn(
                  'text-base leading-4 font-medium break-words',
                  notification.read ? 'text-muted-foreground' : 'text-foreground'
                )}
              >
                {notification.title}
              </p>
              {showStatusBadge && (
                <span
                  className={cn(
                    'inline-flex items-center rounded-lg border px-2 py-0.5 text-xs font-medium leading-4',
                    styles.badge
                  )}
                >
                  {statusLabel}
                </span>
              )}
            </div>
            <span className="shrink-0 pt-0.5 text-[12px] leading-3 font-medium text-muted-foreground">
              {formatNotificationTime(notification.created_at)}
            </span>
          </div>

          <p className="text-sm leading-5 text-secondary-foreground">{notification.message}</p>

          <NotificationActions notification={notification} />
        </div>
      </div>
    </div>
  );
}
