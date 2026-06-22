import { NotificationItem } from '@/components/notification/item';
import { NotificationTabs } from '@/components/notification/tabs';
import {
  NotificationFetchErrorBanner,
  NotificationFetchErrorState,
} from '@/components/notification/error-state';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';
import { cn } from '@/lib/utils';
import {
  fetchNotifications,
  markAllRead,
  selectActiveTab,
  selectError,
  selectFilteredNotifications,
  selectLoading,
  selectTotalCount,
  selectUnreadCount,
} from '@/redux/slices/notificationSlice';
import { ArrowRight, CheckCircle2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

const isUnreadNotification = (notification = {}) => {
  if (typeof notification?.is_read === 'boolean') {
    return !notification.is_read;
  }

  return !(notification?.read_at || notification?.readAt);
};

export function NotificationPanel({ isOpen, onClose }) {
  const { t } = useTranslation(['notifications', 'navigation']);
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [selectedId, setSelectedId] = useState(null);
  const activeTab = useAppSelector(selectActiveTab);
  const filteredNotifications = useAppSelector(selectFilteredNotifications);
  const loading = useAppSelector(selectLoading);
  const error = useAppSelector(selectError);
  const unreadCount = useAppSelector(selectUnreadCount);
  const totalCount = useAppSelector(selectTotalCount);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    dispatch(
      fetchNotifications({
        limit: 20,
        offset: 0,
      })
    );
  }, [dispatch, isOpen]);

  if (!isOpen) return null;

  const visibleUnreadCount = filteredNotifications.filter((notification) =>
    isUnreadNotification(notification)
  ).length;

  // Sort notifications by time (most recent first) for the 'all' tab
  const sortedNotifications =
    activeTab === 'all'
      ? [...filteredNotifications].sort((a, b) => {
          const timeA = new Date(a.created_at || a.createdAt || 0).getTime();
          const timeB = new Date(b.created_at || b.createdAt || 0).getTime();
          return timeB - timeA; // Descending order (newest first)
        })
      : filteredNotifications;

  const handleClose = () => {
    setSelectedId(null);
    onClose();
  };

  const handleNavigateToSettings = () => {
    navigate('/settings/notification');
    handleClose();
  };

  const handleRetry = () => {
    dispatch(
      fetchNotifications({
        limit: 20,
        offset: 0,
      })
    );
  };

  const hasNotifications = filteredNotifications.length > 0;

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={handleClose} aria-hidden="true" />

      <div
        className={cn(
          'fixed right-4 top-[53px] z-50 w-[33vw] min-w-[369px] max-w-[500px] bg-card border border-border rounded-xl',
          'shadow-[0px_1px_2px_-3px_rgba(0,0,0,0.10),0px_5px_10px_-2px_rgba(0,0,0,0.10)] pt-4',
          'animate-in fade-in-0 zoom-in-95 slide-in-from-top-2 duration-200',
          'flex flex-col h-[calc(100vh-61px)]'
        )}
        role="region"
        aria-label={t('notifications:panel.ariaLabel')}
      >
        <div className="flex items-center justify-between gap-3 px-5 pb-4 pt-5">
          <div className="flex items-center gap-2.5 min-w-0">
            <h3 className="text-lg font-semibold leading-none text-[#0f172a] dark:text-[#f1f5f9]">
              {t('header.notifications', { ns: 'navigation' })}
            </h3>
            {unreadCount > 0 && (
              <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#ef4444] px-1.5 text-xs font-bold text-white">
                {unreadCount}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => dispatch(markAllRead())}
                className="text-sm font-medium text-[#2563eb] transition-colors hover:text-[#1d4ed8] dark:text-[#60a5fa] dark:hover:text-[#93c5fd]"
              >
                {t('notifications:panel.markAllRead')}
              </button>
            )}
            <button
              type="button"
              onClick={handleClose}
              className="flex size-8 items-center justify-center rounded-full bg-[#f1f5f9] text-[#64748b] transition-colors hover:bg-[#e2e8f0] dark:bg-[#334155] dark:text-[#94a3b8] dark:hover:bg-[#475569]"
              aria-label={t('notifications:panel.closeAriaLabel')}
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        <NotificationTabs />

        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex h-40 items-center justify-center">
              <p className="text-sm text-[#94a3b8] dark:text-[#64748b]">
                {t('notifications:panel.loading')}
              </p>
            </div>
          ) : error && !hasNotifications ? (
            <NotificationFetchErrorState
              title={t('notifications:error.title')}
              message={t('notifications:error.message')}
              retryLabel={t('notifications:retry')}
              onRetry={handleRetry}
            />
          ) : !hasNotifications ? (
            <div className="flex h-48 flex-col items-center justify-center gap-3 px-6 text-center">
              <CheckCircle2 className="size-8 text-[#cbd5e1] dark:text-[#475569]" />
              <div>
                <p className="text-sm font-medium text-[#475569] dark:text-[#94a3b8]">
                  {t('notifications:panel.empty.title')}
                </p>
                <p className="mt-1 text-xs text-[#94a3b8] dark:text-[#64748b]">
                  {t('notifications:panel.empty.description')}
                </p>
              </div>
            </div>
          ) : (
            <>
              {error && (
                <NotificationFetchErrorBanner
                  message={t('notifications:error.banner')}
                  retryLabel={t('notifications:retry')}
                  onRetry={handleRetry}
                />
              )}
              <div className="divide-y divide-[#f1f5f9] dark:divide-[#334155]">
                {activeTab === 'all'
                  ? sortedNotifications.map((notification) => (
                      <NotificationItem
                        key={notification.id}
                        notification={notification}
                        selected={selectedId === notification.id}
                        onSelect={setSelectedId}
                      />
                    ))
                  : filteredNotifications.map((notification) => (
                      <NotificationItem
                        key={notification.id}
                        notification={notification}
                        selected={selectedId === notification.id}
                        onSelect={setSelectedId}
                      />
                    ))}
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-[#e2e8f0] bg-white px-5 py-3 dark:border-[#334155] dark:bg-[#1e293b]">
          <p className="text-sm text-[#94a3b8] dark:text-[#64748b]">
            {t('notifications:panel.summary', {
              total: activeTab === 'all' ? totalCount : filteredNotifications.length,
              unread: visibleUnreadCount,
            })}
          </p>
          <button
            type="button"
            onClick={handleNavigateToSettings}
            className="flex items-center gap-1.5 text-sm font-semibold text-[#0f172a] transition-colors hover:text-[#2563eb] dark:text-[#e2e8f0] dark:hover:text-[#60a5fa]"
            aria-label={t('notifications:panel.openSettingsAria')}
          >
            {t('notifications:panel.viewAll')}
            <ArrowRight className="size-4" />
          </button>
        </div>
      </div>
    </>
  );
}
