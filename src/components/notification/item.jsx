import { useCallback, useState } from 'react';
import { NOTIFICATION_ICONS, NOTIFICATION_TYPE_STYLES } from '@/components/notification/constants';
import { NotificationActions } from '@/components/notification/actions';
import { NotificationMessage } from '@/components/notification/message';
import { markNotificationRead } from '@/redux/slices/notificationSlice';
import { useAppDispatch } from '@/hooks/useRedux';
import { cn } from '@/lib/utils';
import { formatNotificationTime } from '@/components/notification/time-formatter';
import { getNotificationStatusBadge } from '@/components/notification/status-badge';

export function NotificationItem({ notification }) {
  const dispatch = useAppDispatch();
  const [isMessageExpandable, setIsMessageExpandable] = useState(false);
  const [isMessageExpanded, setIsMessageExpanded] = useState(false);

  const displayType =
    notification.type || (notification.category === 'security' ? 'security' : 'info');
  const Icon = NOTIFICATION_ICONS[displayType] || NOTIFICATION_ICONS.info;
  const styles = NOTIFICATION_TYPE_STYLES[displayType] || NOTIFICATION_TYPE_STYLES.info;

  const { show: showStatusBadge, label: statusLabel } = getNotificationStatusBadge(notification);
  const isUnread =
    typeof notification?.is_read === 'boolean'
      ? !notification.is_read
      : !(notification?.read_at || notification?.readAt);
  const createdAt = notification.created_at;

  const handleExpandableChange = useCallback((nextIsExpandable) => {
    setIsMessageExpandable(nextIsExpandable);

    if (!nextIsExpandable) {
      setIsMessageExpanded(false);
    }
  }, []);

  const handleClick = () => {
    if (isUnread) {
      dispatch(markNotificationRead(notification.id));
    }

    if (isMessageExpandable) {
      setIsMessageExpanded((prevIsExpanded) => !prevIsExpanded);
    }
  };

  return (
    <div
      onClick={handleClick}
      className={cn(
        'border-b border-border px-4 py-4 transition-colors cursor-pointer',
        isUnread ? 'bg-muted/20' : 'bg-card',
        'hover:bg-muted/30'
      )}
      role="button"
      tabIndex={0}
      aria-expanded={isMessageExpandable ? isMessageExpanded : undefined}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleClick();
        }
      }}
      aria-label={`${notification.title}. ${isUnread ? 'Unread' : 'Read'}`}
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
                  isUnread ? 'text-foreground' : 'text-muted-foreground'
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
              {formatNotificationTime(createdAt)}
            </span>
          </div>

          <NotificationMessage
            message={notification.message}
            expanded={isMessageExpanded}
            onExpandableChange={handleExpandableChange}
          />

          <NotificationActions notification={notification} />
        </div>
      </div>
    </div>
  );
}
