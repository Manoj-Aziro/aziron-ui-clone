import { AlertCircle, BellOff } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { NotificationItem } from '@/components/notification/item';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';
import {
  fetchNotifications,
  fetchUnreadCount,
  markAllRead,
  selectError,
  selectLoading,
  selectNotifications,
  selectTotalCount,
  selectUnreadCount,
} from '@/redux/slices/notificationSlice';

import { EMPTY_FILTERS } from './notification-section/constants';
import { NotificationFilterChips } from './notification-section/NotificationFilterChips';
import { NotificationTabsBar } from './notification-section/NotificationTabsBar';
import { NotificationToolbar } from './notification-section/NotificationToolbar';
import {
  applyNotificationFilters,
  applyNotificationTab,
  countActiveFilters,
  isUnreadNotification,
} from './notification-section/utils';

export default function NotificationSection() {
  const dispatch = useAppDispatch();
  const notifications = useAppSelector(selectNotifications);
  const loading = useAppSelector(selectLoading);
  const error = useAppSelector(selectError);
  const unreadCount = useAppSelector(selectUnreadCount);
  const totalCount = useAppSelector(selectTotalCount);

  const [activeTab, setActiveTab] = useState('all');
  const [selectedId, setSelectedId] = useState(null);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  useEffect(() => {
    void dispatch(fetchNotifications({ limit: 100, offset: 0 }));
    void dispatch(fetchUnreadCount());
  }, [dispatch]);

  const tabItems = useMemo(
    () => applyNotificationTab(notifications, activeTab),
    [notifications, activeTab]
  );
  const displayItems = useMemo(() => {
    const filtered = applyNotificationFilters(tabItems, filters);
    // Sort by time (most recent first) for all views
    return [...filtered].sort((a, b) => {
      const timeA = new Date(a.created_at || a.createdAt || 0).getTime();
      const timeB = new Date(b.created_at || b.createdAt || 0).getTime();
      return timeB - timeA; // Descending order (newest first)
    });
  }, [tabItems, filters]);
  const activeFilterCount = countActiveFilters(filters);
  const unreadInView = displayItems.filter((notification) =>
    isUnreadNotification(notification)
  ).length;

  const handleTabChange = (tabId) => {
    setSelectedId(null);
    setActiveTab(tabId);
  };

  const handleFiltersChange = (updater) => {
    setSelectedId(null);
    setFilters((prevFilters) => (typeof updater === 'function' ? updater(prevFilters) : updater));
  };

  const handleRemoveFilter = (key, value) => {
    handleFiltersChange((prevFilters) => ({
      ...prevFilters,
      [key]: prevFilters[key].filter((entry) => entry !== value),
    }));
  };

  const handleClearFilters = () => {
    handleFiltersChange(EMPTY_FILTERS);
  };

  return (
    <Card className="min-h-[calc(100vh-100px)] border-secondary bg-card shadow-none hover:bg-card hover:shadow-none">
      <CardHeader className="space-y-0 border-b border-secondary py-4">
        <NotificationToolbar
          unreadCount={unreadCount}
          notifications={notifications}
          filters={filters}
          onFiltersChange={handleFiltersChange}
          isFilterOpen={isFilterOpen}
          onFilterToggle={() => setIsFilterOpen((prev) => !prev)}
          onFilterClose={() => setIsFilterOpen(false)}
          onMarkAllRead={() => void dispatch(markAllRead())}
        />
      </CardHeader>

      <CardContent className="space-y-5 pt-4">
        {error && (
          <div className="flex items-start gap-3 rounded-[10px] border border-[#fecaca] bg-[#fef2f2] p-3 text-sm text-[#b91c1c] dark:border-[#7f1d1d] dark:bg-[#450a0a] dark:text-[#fca5a5]">
            <AlertCircle className="mt-0.5 size-4 flex-shrink-0" />
            <div>
              <p className="font-medium">Unable to refresh notifications</p>
              <p className="mt-0.5">{error}</p>
            </div>
          </div>
        )}

        <NotificationTabsBar
          activeTab={activeTab}
          notifications={notifications}
          onChange={handleTabChange}
        />

        <NotificationFilterChips
          filters={filters}
          notifications={notifications}
          onRemove={handleRemoveFilter}
          onClear={handleClearFilters}
        />

        {loading ? (
          <div className="flex h-40 items-center justify-center">
            <p className="text-sm text-[#94a3b8] dark:text-[#64748b]">Loading notifications...</p>
          </div>
        ) : displayItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16">
            <div className="flex size-14 items-center justify-center rounded-full border border-[#e2e8f0] bg-[#f8fafc] dark:border-[#334155] dark:bg-[#0f172a]">
              <BellOff size={22} className="text-[#cbd5e1] dark:text-[#64748b]" />
            </div>
            <div className="text-center">
              <p className="text-sm font-medium text-[#475569] dark:text-[#94a3b8]">
                No notifications match
              </p>
              <p className="mt-0.5 text-xs text-[#94a3b8] dark:text-[#64748b]">
                Try adjusting your filters
              </p>
            </div>
          </div>
        ) : (
          <div className="overflow-hidden rounded-[10px] border border-[#e2e8f0] bg-white dark:border-[#334155] dark:bg-[#1e293b]">
            {displayItems.map((notification) => (
              <NotificationItem
                key={notification.id}
                notification={notification}
                selected={selectedId === notification.id}
                onSelect={setSelectedId}
              />
            ))}
          </div>
        )}

        <p className="pb-2 pt-1 text-xs text-[#94a3b8] dark:text-[#64748b]">
          {displayItems.length} notification{displayItems.length !== 1 ? 's' : ''}
          {activeFilterCount > 0 && (
            <span className="font-medium text-[#2563eb]"> (filtered)</span>
          )}{' '}
          · {unreadInView} unread
          {totalCount > notifications.length && activeTab === 'all' && activeFilterCount === 0 && (
            <span>
              {' '}
              · showing {notifications.length} of {totalCount}
            </span>
          )}
        </p>
      </CardContent>
    </Card>
  );
}
