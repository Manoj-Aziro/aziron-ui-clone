import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Bell } from 'lucide-react';
import { NotificationPanel } from '@/components/notification/panel';
import { selectUnreadCount } from '@/redux/slices/notificationSlice';
import { useAppSelector } from '@/hooks/useRedux';
import { useNotificationStream } from '@/hooks/useNotificationStream';

export function AppNotifications() {
  // Initialize SSE notification stream on authenticated app load
  useNotificationStream();

  const [isOpen, setIsOpen] = useState(false);
  const unreadCount = useAppSelector(selectUnreadCount);
  const panel = <NotificationPanel isOpen={isOpen} onClose={() => setIsOpen(false)} />;

  return (
    <>
      <button
        onClick={() => setIsOpen((prev) => !prev)}
        className="relative p-2 hover:bg-muted rounded-lg transition-colors"
        aria-label="Notifications"
        aria-expanded={isOpen}
      >
        <Bell className="size-5" />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 bg-destructive text-white rounded-full min-w-[14px] h-[14px] flex items-center justify-center font-semibold text-[9px] px-0.5 leading-none">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>
      {typeof document !== 'undefined' ? createPortal(panel, document.body) : panel}
    </>
  );
}
