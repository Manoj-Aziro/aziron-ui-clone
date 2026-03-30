import { NotificationItem } from '@/components/notification/item';
import { NotificationTabs } from '@/components/notification/tabs';
import {
  selectFilteredNotifications,
  selectTotalCount,
  selectUnreadCount,
} from '@/redux/slices/notificationSlice';
import { useAppSelector } from '@/hooks/useRedux';
import { cn } from '@/lib/utils';
import { ChevronRight, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export function NotificationPanel({ isOpen, onClose }) {
  const navigate = useNavigate();
  const filteredNotifications = useAppSelector(selectFilteredNotifications);
  const unreadCount = useAppSelector(selectUnreadCount);
  const totalCount = useAppSelector(selectTotalCount);

  if (!isOpen) return null;

  const handleNavigateToSettings = () => {
    navigate('/notification-settings');
    onClose();
  };

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} aria-hidden="true" />

      <div
        className={cn(
          'fixed right-4 top-[56px] z-50 w-80 bg-background border border-border rounded-lg shadow-lg',
          'animate-in fade-in-0 zoom-in-95 slide-in-from-top-2 duration-200',
          'flex flex-col max-h-[calc(100vh-70px)]'
        )}
        role="region"
        aria-label="Notifications panel"
      >
        <div className="flex items-center justify-between border-b px-4 py-3 flex-shrink-0">
          <div>
            <h3 className="text-sm font-semibold">Notifications</h3>
            <p className="text-xs text-muted-foreground mt-0.5">{unreadCount} new</p>
          </div>
          <button
            onClick={onClose}
            className="p-1 hover:bg-muted rounded-md transition-colors"
            aria-label="Close notifications"
          >
            <X className="size-4" />
          </button>
        </div>

        <NotificationTabs />

        <div className="flex-1 overflow-y-auto min-h-0">
          {filteredNotifications.length > 0 ? (
            <div className="divide-y divide-border">
              {filteredNotifications.map((notification) => (
                <NotificationItem key={notification.id} notification={notification} />
              ))}
            </div>
          ) : (
            <div className="flex items-center justify-center h-40 text-muted-foreground">
              <p className="text-sm">No notifications in this category</p>
            </div>
          )}
        </div>

        <div className="border-t px-4 py-3 flex-shrink-0 flex items-center justify-between">
          <p className="text-xs text-muted-foreground">
            {totalCount} total • {unreadCount} unread
          </p>
          <button
            onClick={handleNavigateToSettings}
            className="flex items-center gap-1 text-xs text-primary hover:underline font-medium transition-colors"
            aria-label="Navigate to notification settings"
          >
            Notification settings
            <ChevronRight className="size-3" />
          </button>
        </div>
      </div>
    </>
  );
}
