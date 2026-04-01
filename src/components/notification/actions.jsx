import {
  executeAction,
  markNotificationRead,
  selectPendingActions,
  dismissNotification,
} from '@/redux/slices/notificationSlice';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Check, Loader2, X } from 'lucide-react';

const ACTION_TYPE_STYLES = {
  success: { variant: 'primary', className: 'bg-success hover:bg-success/90 text-white' },
  danger: { variant: 'destructive', className: '' },
  warning: { variant: 'outline', className: 'border-warning text-warning hover:bg-warning/10' },
  info: { variant: 'outline', className: 'border-info text-info hover:bg-info/10' },
  default: { variant: 'outline', className: '' },
};

function getActionStyle(type) {
  return ACTION_TYPE_STYLES[type] ?? ACTION_TYPE_STYLES.default;
}

export function NotificationActions({ notification }) {
  const dispatch = useAppDispatch();
  const pendingActions = useAppSelector(selectPendingActions);
  const hasActions = notification.actions?.length > 0;

  if (!hasActions && notification.read) return null;

  return (
    <div className="flex items-start justify-between gap-3">
      {hasActions ? (
        <div className="flex flex-row items-center gap-[9px] flex-wrap">
          {notification.actions.map((action) => {
            const { variant, className } = getActionStyle(action.type);
            const key = `${notification.id}:${action.action_type}`;
            const status = pendingActions[key];
            const isLoading = status === 'loading';
            const isError = status === 'error';

            return (
              <Button
                key={action.action_type}
                size="sm"
                variant={variant}
                disabled={isLoading}
                onClick={(e) => {
                  e.stopPropagation();
                  dispatch(
                    executeAction({
                      notificationId: notification.id,
                      actionId: action.action_type,
                      actionType: action.action_type,
                      payload: action.action_payload || {},
                    })
                  );
                }}
                className={cn(
                  'h-8 px-3 text-xs font-medium transition-opacity',
                  isLoading && 'opacity-70 cursor-not-allowed',
                  isError && 'border-destructive text-destructive',
                  className
                )}
              >
                {isLoading ? (
                  <>
                    <Loader2 className="size-3 animate-spin mr-1.5" />
                    {action.label}
                  </>
                ) : isError ? (
                  <>{action.label} (Retry)</>
                ) : (
                  action.label
                )}
              </Button>
            );
          })}
        </div>
      ) : (
        <span />
      )}

      <div className="flex items-center gap-1">
        {!notification.read && (
          <button
            type="button"
            aria-label="Mark as read"
            onClick={(e) => {
              e.stopPropagation();
              dispatch(markNotificationRead(notification.id));
            }}
            className="size-8 rounded-md flex items-center justify-center text-primary hover:bg-muted transition-colors"
            title="Mark as read"
          >
            <Check className="size-4" />
          </button>
        )}

        <button
          type="button"
          aria-label="Dismiss"
          onClick={(e) => {
            e.stopPropagation();
            dispatch(dismissNotification(notification.id));
          }}
          className="size-8 rounded-md flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          title="Dismiss"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}
