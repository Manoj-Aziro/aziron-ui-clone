import { useState } from 'react';
import {
  getNotificationDisplayTag,
  getNotificationInitials,
  getNotificationVisualType,
  NOTIFICATION_ICONS,
  NOTIFICATION_TYPE_STYLES,
} from '@/components/notification/constants';
import { NotificationActions } from '@/components/notification/actions';
import { NotificationMessage } from '@/components/notification/message';
import { markNotificationRead, dismissNotification } from '@/redux/slices/notificationSlice';
import { useAppDispatch } from '@/hooks/useRedux';
import { cn } from '@/lib/utils';
import { formatNotificationTime } from '@/components/notification/time-formatter';
import { getNotificationStatusBadge } from '@/components/notification/status-badge';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import PropTypes from 'prop-types';

const notificationIdPropType = PropTypes.oneOfType([PropTypes.string, PropTypes.number]);

const notificationActionPropType = PropTypes.shape({
  action_type: PropTypes.string,
});

const notificationPropType = PropTypes.shape({
  id: notificationIdPropType,
  title: PropTypes.string,
  message: PropTypes.string,
  type: PropTypes.string,
  category: PropTypes.string,
  status: PropTypes.string,
  is_read: PropTypes.bool,
  read_at: PropTypes.string,
  readAt: PropTypes.string,
  created_at: PropTypes.string,
  createdAt: PropTypes.string,
  actions: PropTypes.arrayOf(notificationActionPropType),
  persistent: PropTypes.bool,
  metadata: PropTypes.object,
});

function hasUsableActions(notification = {}) {
  if (String(notification?.status || '').toLowerCase() === 'actioned') {
    return false;
  }

  return (notification?.actions || []).some((action) => action?.action_type !== 'dismiss');
}

export function NotificationItem({ notification, selected, onSelect }) {
  const { t } = useTranslation('notifications');
  const dispatch = useAppDispatch();
  const [internalExpanded, setInternalExpanded] = useState(false);

  const rawType = String(notification?.type || '').toLowerCase();
  const displayType =
    rawType ||
    (String(notification?.category || '').toLowerCase() === 'security' ? 'security' : 'info');
  const visualType = getNotificationVisualType(notification);
  const Icon =
    NOTIFICATION_ICONS[displayType] || NOTIFICATION_ICONS[visualType] || NOTIFICATION_ICONS.info;
  const styles = NOTIFICATION_TYPE_STYLES[visualType] || NOTIFICATION_TYPE_STYLES.info;

  const {
    show: showStatusBadge,
    label: statusLabel,
    type: statusType,
  } = getNotificationStatusBadge(notification);
  const translatedStatusLabel = t(`status.${statusType}`, { defaultValue: statusLabel });
  const isUnread =
    typeof notification?.is_read === 'boolean'
      ? !notification.is_read
      : !(notification?.read_at || notification?.readAt);
  const createdAt = notification?.created_at || notification?.createdAt;
  const tagLabels = getNotificationDisplayTag(notification);
  const avatarInitials = getNotificationInitials(notification);
  const visibleActionCount = hasUsableActions(notification)
    ? (notification?.actions || []).filter((action) => action?.action_type !== 'dismiss').length
    : 0;
  const isPersistent = Boolean(
    notification?.persistent ||
    notification?.status === 'pending' ||
    notification?.status === 'snoozed'
  );
  const hasExpandableContent = visibleActionCount > 0;
  const isControlled = typeof selected === 'boolean';
  const isExpanded = isControlled ? selected && hasExpandableContent : internalExpanded;

  const handleClick = () => {
    if (isUnread) {
      dispatch(markNotificationRead(notification.id));
    }

    if (hasExpandableContent) {
      if (isControlled) {
        onSelect?.(isExpanded ? null : notification.id);
      } else {
        setInternalExpanded((prevIsExpanded) => !prevIsExpanded);
      }
    }
  };

  const handleDelete = (e) => {
    e.stopPropagation();
    dispatch(dismissNotification(notification.id));
  };

  return (
    <div className="group relative">
      <button
        type="button"
        onClick={handleClick}
        className={cn(
          'block w-full cursor-pointer border-b border-[#f1f5f9] text-left transition-colors last:border-b-0 dark:border-[#334155]',
          isExpanded
            ? 'bg-[#f8fafc] dark:bg-[#0f172a]'
            : 'bg-white hover:bg-[#f8fafc] dark:bg-[#1e293b] dark:hover:bg-[#0f172a]'
        )}
        aria-expanded={hasExpandableContent ? isExpanded : undefined}
        aria-label={t('item.ariaLabel', {
          title: notification.title,
          status: isUnread ? t('item.status.unread') : t('item.status.read'),
        })}
      >
        <div className="flex items-start gap-3 px-4 py-4">
          <div className="mt-[18px] flex w-2.5 shrink-0 justify-center">
            {isUnread ? (
              <div
                className={cn(
                  'size-2 rounded-full opacity-50',
                  visualType === 'critical' && 'animate-pulse !opacity-100'
                )}
                style={{ backgroundColor: styles.dot }}
              />
            ) : (
              <div className="size-2 rounded-full bg-[#e2e8f0] dark:bg-[#334155]" />
            )}
          </div>

          <div className="relative shrink-0">
            <div
              className="flex size-10 items-center justify-center rounded-full text-sm font-bold text-white select-none"
              style={{ backgroundColor: styles.avatarBg }}
            >
              {avatarInitials}
            </div>
            <div
              className="absolute -bottom-1 -right-1 flex size-5 items-center justify-center rounded-full border-2 border-white dark:border-[#1e293b]"
              style={{ backgroundColor: styles.badgeBg }}
            >
              <Icon className="size-[10px] text-white" strokeWidth={2.5} />
            </div>
          </div>

          <div className="relative min-w-0 flex-1">
            <p className="min-w-0 text-sm leading-snug text-[#0f172a] dark:text-[#f1f5f9]">
              <span className="font-semibold break-words">
                {t(notification.title, notification.metadata || {})}
              </span>
            </p>

            <NotificationMessage
              message={notification.message}
              className="mt-1 text-xs leading-snug text-[#64748b] dark:text-[#94a3b8]"
            />

            <div className="mt-2 flex flex-wrap items-center gap-2">
              {tagLabels.map((tag) => (
                <span
                  key={`${notification.id}-${tag}`}
                  className="rounded border px-[6px] py-[2px] text-[11px] font-bold tracking-wide"
                  style={{
                    color: styles.accent,
                    backgroundColor: `${styles.accent}12`,
                    borderColor: `${styles.accent}30`,
                  }}
                >
                  {t(`tags.${tag.toLowerCase()}`, { defaultValue: tag })}
                </span>
              ))}

              {showStatusBadge && (
                <span
                  className={cn(
                    'rounded border px-[6px] py-[2px] text-[11px] font-semibold',
                    styles.badge
                  )}
                >
                  {translatedStatusLabel}
                </span>
              )}

              <span className="text-sm text-[#94a3b8] dark:text-[#64748b]">
                {formatNotificationTime(createdAt, t)}
              </span>

              {isPersistent && (
                <span className="rounded border border-[#e2e8f0] bg-[#f8fafc] px-1.5 py-[2px] text-[11px] font-medium text-[#64748b] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#94a3b8]">
                  {t('item.persistent')}
                </span>
              )}
            </div>

            {isExpanded && (
              <NotificationActions notification={notification} expanded={isExpanded} />
            )}
          </div>
        </div>
      </button>

      {/* Delete button - appears on hover */}
      <button
        type="button"
        onClick={handleDelete}
        className="absolute right-2 top-2 hidden size-5 items-center justify-center text-[#1f2937] transition-opacity hover:opacity-60 group-hover:flex dark:text-white dark:hover:opacity-60"
        aria-label={t('item.deleteButton', { defaultValue: 'Delete notification' })}
        title={t('item.deleteButton', { defaultValue: 'Delete notification' })}
      >
        <X className="size-3" strokeWidth={2.5} />
      </button>
    </div>
  );
}

NotificationItem.propTypes = {
  notification: notificationPropType,
  selected: PropTypes.bool,
  onSelect: PropTypes.func,
};
