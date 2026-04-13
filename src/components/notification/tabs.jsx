import { NOTIFICATION_TABS } from '@/components/notification/constants';
import {
  selectActiveTab,
  selectNotifications,
  setActiveTab,
} from '@/redux/slices/notificationSlice';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';
import { cn } from '@/lib/utils';
import { useTranslation } from 'react-i18next';

const isUnreadNotification = (notification = {}) => {
  if (typeof notification?.is_read === 'boolean') {
    return !notification.is_read;
  }

  return !(notification?.read_at || notification?.readAt);
};

const getUnreadCountForTab = (notifications, tabId) => {
  const matchesTab = (notification) => {
    if (tabId === 'all') return true;
    if (tabId === 'approvals') {
      return (
        notification?.category === 'approvals' ||
        notification?.category === 'approval' ||
        notification?.type === 'approval'
      );
    }
    if (tabId === 'security') {
      return notification?.category === 'security' || notification?.type === 'security';
    }
    return false;
  };

  return notifications.filter(
    (notification) => matchesTab(notification) && isUnreadNotification(notification)
  ).length;
};

export function NotificationTabs() {
  const { t } = useTranslation('notifications');
  const dispatch = useAppDispatch();
  const activeTab = useAppSelector(selectActiveTab);
  const notifications = useAppSelector(selectNotifications);

  return (
    <div
      className="flex items-center gap-0 px-5 border-b border-[#e2e8f0] dark:border-[#334155]"
      role="tablist"
      aria-label={t('tabs.ariaLabel')}
    >
      {NOTIFICATION_TABS.map((tab) => {
        const isActive = activeTab === tab.id;
        const unreadCount = getUnreadCountForTab(notifications, tab.id);

        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => dispatch(setActiveTab(tab.id))}
            className={cn(
              'relative mr-6 flex items-center gap-1.5 pb-3 pt-2 text-sm font-medium transition-colors',
              isActive
                ? 'text-[#2563eb] dark:text-[#60a5fa]'
                : 'text-[#64748b] hover:text-[#0f172a] dark:text-[#94a3b8] dark:hover:text-[#f1f5f9]'
            )}
          >
            <span>{t(`tabs.${tab.id}`, { defaultValue: tab.label })}</span>
            {unreadCount > 0 && (
              <span
                className={cn(
                  'flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-bold',
                  isActive
                    ? 'bg-[#2563eb] text-white'
                    : 'bg-[#f1f5f9] text-[#64748b] dark:bg-[#334155] dark:text-[#94a3b8]'
                )}
              >
                {unreadCount}
              </span>
            )}
            {isActive && (
              <span className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-[#2563eb] dark:bg-[#60a5fa]" />
            )}
          </button>
        );
      })}
    </div>
  );
}
