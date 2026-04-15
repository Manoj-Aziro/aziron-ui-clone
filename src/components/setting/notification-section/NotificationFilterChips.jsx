import { X } from 'lucide-react';

import {
  getNotificationDisplayTag,
  getNotificationVisualType,
  NOTIFICATION_TYPE_STYLES,
} from '@/components/notification/constants';

import { FILTER_STATUS_OPTIONS } from './constants';
import { countActiveFilters } from './utils';

export function NotificationFilterChips({ filters, notifications, onRemove, onClear }) {
  const activeFilterCount = countActiveFilters(filters);

  if (activeFilterCount === 0) {
    return null;
  }

  const chips = [
    ...filters.types.map((value) => {
      const styles = NOTIFICATION_TYPE_STYLES[value] || NOTIFICATION_TYPE_STYLES.info;
      return {
        key: 'types',
        value,
        label: styles.label,
        color: styles.accent,
      };
    }),
    ...filters.statuses.map((value) => ({
      key: 'statuses',
      value,
      label: FILTER_STATUS_OPTIONS.find((option) => option.value === value)?.label ?? value,
      color: '#64748b',
    })),
    ...filters.tags.map((value) => {
      const sample = notifications.find((notification) =>
        getNotificationDisplayTag(notification).includes(value)
      );
      const styles =
        NOTIFICATION_TYPE_STYLES[getNotificationVisualType(sample)] ||
        NOTIFICATION_TYPE_STYLES.info;

      return {
        key: 'tags',
        value,
        label: value,
        color: styles.accent,
      };
    }),
  ];

  return (
    <div className="-mt-1 flex flex-wrap items-center gap-2">
      <span className="text-xs text-[#94a3b8]">Active:</span>
      {chips.map(({ key, value, label, color }) => (
        <button
          key={`${key}-${value}`}
          type="button"
          onClick={() => onRemove(key, value)}
          className="flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold text-white transition-opacity hover:opacity-80"
          style={{ backgroundColor: color }}
        >
          {label}
          <X size={9} strokeWidth={2.5} />
        </button>
      ))}
      <button
        type="button"
        onClick={onClear}
        className="text-xs font-medium text-[#64748b] transition-colors hover:text-[#ef4444]"
      >
        Clear all
      </button>
    </div>
  );
}
