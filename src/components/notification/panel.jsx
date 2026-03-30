import { NotificationItem } from '@/components/notification/item';
import { NotificationTabs } from '@/components/notification/tabs';
import {
  selectFilteredNotifications,
  selectTotalCount,
  selectUnreadCount,
} from '@/redux/slices/notificationSlice';
import { useAppSelector } from '@/hooks/useRedux';
import { cn } from '@/lib/utils';
import { ArrowRight, X } from 'lucide-react';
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
          'fixed right-4 top-[56px] z-50 w-[369px] max-w-[calc(100vw-2rem)] bg-card border border-border rounded-xl',
          'shadow-[0px_1px_2px_-3px_rgba(0,0,0,0.10),0px_5px_10px_-2px_rgba(0,0,0,0.10)] pt-4',
          'animate-in fade-in-0 zoom-in-95 slide-in-from-top-2 duration-200',
          'flex flex-col h-[calc(100vh-70px)] max-h-[640px]'
        )}
        role="region"
        aria-label="Notifications panel"
      >
        <div className="flex-shrink-0 px-4 pb-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-base leading-4 font-medium text-card-foreground">
                Notifications
              </h3>
              <p className="mt-1.5 text-sm leading-5 text-muted-foreground">{unreadCount} new</p>
            </div>
            <button
              onClick={onClose}
              className="size-5 rounded-md text-primary hover:bg-muted transition-colors flex items-center justify-center"
              aria-label="Close notifications"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        <NotificationTabs />

        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
          {filteredNotifications.length > 0 ? (
            <div>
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

        <div className="flex-shrink-0 border-t border-border px-6 py-6">
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-1.5 text-sm leading-5 text-muted-foreground">
              <span>{totalCount} Total</span>
              <span className="size-[3px] rounded-full bg-muted-foreground" />
              <span>{unreadCount} unread</span>
            </p>
            <button
              onClick={handleNavigateToSettings}
              className="flex items-center gap-1.5 h-8 px-3 rounded-md text-xs font-medium leading-4 text-foreground hover:bg-muted transition-colors"
              aria-label="Navigate to notification settings"
            >
              Notification settings
              <ArrowRight className="size-4" />
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
