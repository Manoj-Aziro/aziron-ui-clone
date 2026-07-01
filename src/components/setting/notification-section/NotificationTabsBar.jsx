import { cn } from '@/lib/utils';
import { useTranslation } from 'react-i18next';
import PropTypes from 'prop-types';

import { SETTINGS_NOTIFICATION_TABS } from './constants';
import { getUnreadCountForTab } from './utils';

export function NotificationTabsBar({ activeTab, notifications, onChange }) {
  const { t } = useTranslation('notifications');
  return (
    <div className="-mb-1 flex items-center gap-1 border-b border-[#e2e8f0] dark:border-[#334155]">
      {SETTINGS_NOTIFICATION_TABS.map(({ id, label }) => {
        const isActive = activeTab === id;
        const unreadTabCount = getUnreadCountForTab(notifications, id);
        // Try to translate using the label as i18n key, or use label.startsWith pattern
        const translatedLabel = label.startsWith('tabs.')
          ? t(label)
          : t(`tabs.${id}`, { defaultValue: label });

        return (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            className={cn(
              '-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors',
              isActive
                ? 'border-[#2563eb] text-[#2563eb] dark:text-[#60a5fa]'
                : 'border-transparent text-[#64748b] hover:text-[#0f172a] dark:text-[#94a3b8] dark:hover:text-[#f1f5f9]'
            )}
          >
            {translatedLabel}
            {unreadTabCount > 0 && (
              <span
                className={cn(
                  'flex h-[16px] min-w-[16px] items-center justify-center rounded-full px-1 text-xs font-bold',
                  isActive
                    ? 'bg-[#2563eb] text-white'
                    : 'bg-[#f1f5f9] text-[#64748b] dark:bg-[#334155] dark:text-[#94a3b8]'
                )}
              >
                {unreadTabCount}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

NotificationTabsBar.propTypes = {
  activeTab: PropTypes.string.isRequired,
  notifications: PropTypes.arrayOf(PropTypes.object).isRequired,
  onChange: PropTypes.func.isRequired,
};
