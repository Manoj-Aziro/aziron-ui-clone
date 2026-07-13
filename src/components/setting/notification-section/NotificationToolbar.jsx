import { useEffect, useMemo, useRef } from 'react';
import PropTypes from 'prop-types';
import { CheckCheck, Filter, SlidersHorizontal } from 'lucide-react';
import { Trans, useTranslation } from 'react-i18next';

import { getNotificationVisualType } from '@/components/notification/constants';
import { CardDescription, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

import { EMPTY_FILTERS, FILTER_STATUS_OPTIONS } from './constants';
import { countActiveFilters, getNotificationTagOptions, getNotificationTypeOptions } from './utils';

const filtersPropType = PropTypes.shape({
  types: PropTypes.arrayOf(PropTypes.string),
  statuses: PropTypes.arrayOf(PropTypes.string),
  tags: PropTypes.arrayOf(PropTypes.string),
});

const notificationPropType = PropTypes.shape({
  type: PropTypes.string,
  status: PropTypes.string,
  tags: PropTypes.arrayOf(PropTypes.string),
});

const typeOptionPropType = PropTypes.shape({
  value: PropTypes.string,
  label: PropTypes.string,
  color: PropTypes.string,
});

const tagOptionPropType = PropTypes.shape({
  tag: PropTypes.string,
  color: PropTypes.string,
});

const anchorRefPropType = PropTypes.shape({
  current: PropTypes.shape({
    contains: PropTypes.func,
  }),
});

function NotificationFilterPanel({
  filters,
  notifications,
  onChange,
  onClose,
  anchorRef,
  typeOptions,
  tagOptions,
  t,
}) {
  const panelRef = useRef(null);

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (
        panelRef.current &&
        !panelRef.current.contains(event.target) &&
        anchorRef.current &&
        !anchorRef.current.contains(event.target)
      ) {
        onClose();
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [anchorRef, onClose]);

  const toggleFilter = (key, value) => {
    onChange((prevFilters) => ({
      ...prevFilters,
      [key]: prevFilters[key].includes(value)
        ? prevFilters[key].filter((entry) => entry !== value)
        : [...prevFilters[key], value],
    }));
  };

  const hasActiveFilters = countActiveFilters(filters) > 0;

  return (
    <div
      ref={panelRef}
      className="absolute right-0 top-full z-50 mt-2 w-[260px] rounded-[12px] border border-[#e2e8f0] bg-white dark:border-[#334155] dark:bg-[#1e293b]"
      style={{ boxShadow: '0 8px 32px rgba(15,23,42,0.12)' }}
    >
      <div className="flex items-center justify-between border-b border-[#f1f5f9] px-4 pb-2.5 pt-3 dark:border-[#334155]">
        <div className="flex items-center gap-2">
          <SlidersHorizontal size={13} className="text-[#475569] dark:text-[#94a3b8]" />
          <span className="text-sm font-semibold text-[#0f172a] dark:text-[#f1f5f9]">
            {t('toolbar.filters_panel_title')}
          </span>
          {hasActiveFilters && (
            <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#2563eb] px-1 text-xs font-bold text-white">
              {countActiveFilters(filters)}
            </span>
          )}
        </div>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={() => onChange(EMPTY_FILTERS)}
            className="text-xs font-medium text-[#ef4444] transition-colors hover:text-[#dc2626]"
          >
            {t('toolbar.clear_all')}
          </button>
        )}
      </div>

      <div className="flex flex-col gap-3 p-3">
        <div>
          <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#94a3b8]">
            {t('filter.type_label')}
          </p>
          {typeOptions.map(({ value, label, color }) => {
            const isActive = filters.types.includes(value);
            const count = notifications.filter(
              (notification) => getNotificationVisualType(notification) === value
            ).length;

            return (
              <button
                key={value}
                type="button"
                onClick={() => toggleFilter('types', value)}
                className={cn(
                  'flex w-full items-center gap-2 rounded-[5px] px-2 py-1.5 text-left text-sm transition-colors',
                  isActive
                    ? 'bg-[#f8fafc] dark:bg-[#0f172a]'
                    : 'hover:bg-[#f8fafc] dark:hover:bg-[#0f172a]'
                )}
              >
                <span
                  className="flex size-4 flex-shrink-0 items-center justify-center rounded border-2 transition-colors"
                  style={
                    isActive
                      ? { backgroundColor: color, borderColor: color }
                      : { borderColor: '#cbd5e1' }
                  }
                >
                  {isActive && (
                    <svg width="8" height="6" viewBox="0 0 8 6" fill="none">
                      <path
                        d="M1 3l2 2 4-4"
                        stroke="white"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}
                </span>
                <span
                  className="size-2 flex-shrink-0 rounded-full"
                  style={{ backgroundColor: color }}
                />
                <span
                  className={cn(
                    'text-sm',
                    isActive
                      ? 'font-medium text-[#0f172a] dark:text-[#f1f5f9]'
                      : 'text-[#475569] dark:text-[#94a3b8]'
                  )}
                >
                  {label}
                </span>
                <span className="ml-auto text-xs text-[#94a3b8]">{count}</span>
              </button>
            );
          })}
        </div>

        <div>
          <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#94a3b8]">
            {t('filter.status_label')}
          </p>
          {FILTER_STATUS_OPTIONS.map(({ value, label }) => {
            const isActive = filters.statuses.includes(value);

            return (
              <button
                key={value}
                type="button"
                onClick={() => toggleFilter('statuses', value)}
                className={cn(
                  'flex w-full items-center gap-2 rounded-[5px] px-2 py-1.5 text-left text-sm transition-colors',
                  isActive
                    ? 'bg-[#f8fafc] dark:bg-[#0f172a]'
                    : 'hover:bg-[#f8fafc] dark:hover:bg-[#0f172a]'
                )}
              >
                <span
                  className={cn(
                    'flex size-4 flex-shrink-0 items-center justify-center rounded border-2 transition-colors',
                    isActive ? 'border-[#2563eb] bg-[#2563eb]' : 'border-[#cbd5e1]'
                  )}
                >
                  {isActive && (
                    <svg width="8" height="6" viewBox="0 0 8 6" fill="none">
                      <path
                        d="M1 3l2 2 4-4"
                        stroke="white"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}
                </span>
                <span
                  className={cn(
                    'text-sm',
                    isActive
                      ? 'font-medium text-[#0f172a] dark:text-[#f1f5f9]'
                      : 'text-[#475569] dark:text-[#94a3b8]'
                  )}
                >
                  {t(label)}
                </span>
              </button>
            );
          })}
        </div>

        <div>
          <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#94a3b8]">
            {t('filter.tag_label')}
          </p>
          <div className="flex flex-wrap gap-1">
            {tagOptions.map(({ tag, color }) => {
              const isActive = filters.tags.includes(tag);

              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleFilter('tags', tag)}
                  className={cn(
                    'rounded border px-2 py-[2px] text-xs font-bold tracking-wide transition-all',
                    isActive
                      ? 'border-transparent text-white'
                      : 'border-[#e2e8f0] bg-[#f8fafc] text-[#475569] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#94a3b8]'
                  )}
                  style={isActive ? { backgroundColor: color, borderColor: color } : {}}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

NotificationFilterPanel.propTypes = {
  filters: filtersPropType,
  notifications: PropTypes.arrayOf(notificationPropType),
  onChange: PropTypes.func,
  onClose: PropTypes.func,
  anchorRef: anchorRefPropType,
  typeOptions: PropTypes.arrayOf(typeOptionPropType),
  tagOptions: PropTypes.arrayOf(tagOptionPropType),
  t: PropTypes.func,
};

export function NotificationToolbar({
  unreadCount,
  notifications,
  filters,
  onFiltersChange,
  isFilterOpen,
  onFilterToggle,
  onFilterClose,
  onMarkAllRead,
}) {
  const { t } = useTranslation('notifications');
  const filterButtonRef = useRef(null);
  const activeFilterCount = countActiveFilters(filters);
  const typeOptions = useMemo(() => getNotificationTypeOptions(notifications), [notifications]);
  const tagOptions = useMemo(() => getNotificationTagOptions(notifications), [notifications]);

  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <CardTitle className="text-lg font-medium text-foreground">{t('toolbar.title')}</CardTitle>
        <CardDescription className="mt-0.5 text-sm text-secondary-foreground">
          {unreadCount > 0 ? (
            <Trans
              ns="notifications"
              i18nKey="toolbar.unread_summary"
              values={{
                count: unreadCount,
                plural: unreadCount === 1 ? '' : 's',
              }}
              components={{
                strong: <strong className="font-semibold text-foreground" />,
              }}
            />
          ) : (
            t('toolbar.all_read')
          )}
        </CardDescription>
      </div>

      <div className="flex items-center gap-2">
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-[#e2e8f0] px-3 text-sm font-medium text-[#374151] transition-colors hover:bg-[#f8fafc] dark:border-[#334155] dark:text-[#cbd5e1] dark:hover:bg-[#334155]"
          >
            <CheckCheck size={13} />
            {t('toolbar.markAllAsRead')}
          </button>
        )}

        <div className="relative">
          <button
            ref={filterButtonRef}
            type="button"
            onClick={onFilterToggle}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-[6px] border px-3 text-sm font-medium transition-colors',
              isFilterOpen || activeFilterCount > 0
                ? 'border-[#2563eb] bg-[#2563eb] text-white hover:bg-[#1d4ed8]'
                : 'border-[#e2e8f0] text-[#374151] hover:bg-[#f8fafc] dark:border-[#334155] dark:text-[#cbd5e1] dark:hover:bg-[#334155]'
            )}
          >
            <Filter size={13} />
            {t('toolbar.filter')}
            {activeFilterCount > 0 && (
              <span className="flex h-[16px] min-w-[16px] items-center justify-center rounded-full bg-white px-1 text-xs font-bold text-[#2563eb]">
                {activeFilterCount}
              </span>
            )}
          </button>

          {isFilterOpen && (
            <NotificationFilterPanel
              filters={filters}
              notifications={notifications}
              onChange={onFiltersChange}
              onClose={onFilterClose}
              anchorRef={filterButtonRef}
              typeOptions={typeOptions}
              tagOptions={tagOptions}
              t={t}
            />
          )}
        </div>
      </div>
    </div>
  );
}

NotificationToolbar.propTypes = {
  unreadCount: PropTypes.number,
  notifications: PropTypes.arrayOf(notificationPropType),
  filters: filtersPropType,
  onFiltersChange: PropTypes.func,
  isFilterOpen: PropTypes.bool,
  onFilterToggle: PropTypes.func,
  onFilterClose: PropTypes.func,
  onMarkAllRead: PropTypes.func,
};
