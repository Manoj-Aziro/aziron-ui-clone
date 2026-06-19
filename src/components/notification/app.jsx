import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Bell } from 'lucide-react';
import { NotificationPanel } from '@/components/notification/panel';
import { selectUnreadCount } from '@/redux/slices/notificationSlice';
import { useAppSelector } from '@/hooks/useRedux';
import { useNotificationStream } from '@/hooks/useNotificationStream';
import { useTranslation } from 'react-i18next';

export function AppNotifications() {
  const { t } = useTranslation('notifications');
  useNotificationStream();

  const [isOpen, setIsOpen] = useState(false);
  const unreadCount = useAppSelector(selectUnreadCount);
  const panel = <NotificationPanel isOpen={isOpen} onClose={() => setIsOpen(false)} />;

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="relative flex size-9 items-center justify-center rounded-full text-[#64748b] transition-colors hover:bg-[#f1f5f9] hover:text-[#0f172a] dark:text-[#94a3b8] dark:hover:bg-[#334155] dark:hover:text-[#f8fafc]"
        aria-label={t('panel.ariaLabel', { defaultValue: 'Toggle notifications panel' })}
        aria-expanded={isOpen}
      >
        <Bell className="size-[18px]" />
        {unreadCount > 0 && (
          <span className="absolute right-2.5 top-2 size-2 rounded-full bg-[#ef4444] shadow-sm" />
        )}
      </button>
      {typeof document !== 'undefined' ? createPortal(panel, document.body) : panel}
    </>
  );
}
