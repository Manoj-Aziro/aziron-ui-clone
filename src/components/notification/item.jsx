import { NOTIFICATION_ICONS, NOTIFICATION_TYPE_STYLES } from '@/components/notification/constants';
import { markAsRead, triggerAction } from '@/redux/slices/notificationSlice';
import { useAppDispatch } from '@/hooks/useRedux';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function NotificationItem({ notification }) {
  const dispatch = useAppDispatch();
  const { type = 'info' } = notification;
  const Icon = NOTIFICATION_ICONS[type];
  const styles = NOTIFICATION_TYPE_STYLES[type];

  const handleClick = () => {
    if (!notification.read) {
      dispatch(markAsRead(notification.id));
    }
  };

  return (
    <div
      onClick={handleClick}
      className={cn(
        'border-l-4 px-4 py-3 transition-colors cursor-pointer',
        notification.read ? 'bg-background' : 'bg-muted/40',
        styles.border,
        'hover:bg-muted/60'
      )}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          handleClick();
        }
      }}
      aria-label={`${notification.title}. ${notification.read ? 'Read' : 'Unread'}`}
    >
      <div className="flex items-start gap-3">
        <div className={`flex-shrink-0 mt-1 ${styles.icon}`}>
          <Icon className="size-4" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="flex-1">
              <p
                className={`text-sm font-semibold truncate ${notification.read ? 'text-muted-foreground' : 'text-foreground'}`}
              >
                {notification.title}
              </p>
              <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                {notification.description}
              </p>
            </div>

            {!notification.read && (
              <div className="flex-shrink-0 h-2 w-2 rounded-full bg-primary mt-2" />
            )}
          </div>

          <div className="flex items-center gap-2 mt-2">
            <span className="text-xs text-muted-foreground">{notification.timestamp}</span>
            {notification.type === 'error' && (
              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${styles.badge}`}>
                CRITICAL
              </span>
            )}
            {notification.type === 'warning' && (
              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${styles.badge}`}>
                WARNING
              </span>
            )}
          </div>

          {notification.actions && notification.actions.length > 0 && (
            <div className="flex gap-2 mt-3">
              {notification.actions.map((action) => (
                <Button
                  key={action.actionId}
                  size="sm"
                  variant={action.primary ? 'default' : 'outline'}
                  onClick={(e) => {
                    e.stopPropagation();
                    dispatch(
                      triggerAction({ notificationId: notification.id, actionId: action.actionId })
                    );
                  }}
                  className="text-xs h-7"
                >
                  {action.label}
                </Button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
