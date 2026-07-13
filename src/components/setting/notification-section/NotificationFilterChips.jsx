import { X } from 'lucide-react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';

import {
  getNotificationDisplayTag,
  getNotificationVisualType,
  NOTIFICATION_TYPE_STYLES,
} from '@/components/notification/constants';

import { FILTER_STATUS_OPTIONS } from './constants';
import { countActiveFilters } from './utils';

const filtersPropType = PropTypes.shape({
  types: PropTypes.arrayOf(PropTypes.string),
  statuses: PropTypes.arrayOf(PropTypes.string),
  tags: PropTypes.arrayOf(PropTypes.string),
});

const notificationPropType = PropTypes.shape({
  type: PropTypes.string,
  visualType: PropTypes.string,
  category: PropTypes.string,
  tags: PropTypes.arrayOf(PropTypes.string),
});

export function NotificationFilterChips({ filters, notifications, onRemove, onClear }) {
  const { t } = useTranslation('notifications');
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
    ...filters.statuses.map((value) => {
      const option = FILTER_STATUS_OPTIONS.find((opt) => opt.value === value);
      const rawLabel = option?.label ?? value;
      const translatedLabel = rawLabel.startsWith('filter.status_options.')
        ? t(rawLabel)
        : rawLabel;
      return {
        key: 'statuses',
        value,
        label: translatedLabel,
        color: '#64748b',
      };
    }),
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
      <span className="text-xs text-[#94a3b8]">{t('filter.active_label')}</span>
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
        {t('toolbar.clear_all')}
      </button>
    </div>
  );
}

NotificationFilterChips.propTypes = {
  filters: filtersPropType,
  notifications: PropTypes.arrayOf(notificationPropType),
  onRemove: PropTypes.func,
  onClear: PropTypes.func,
};
