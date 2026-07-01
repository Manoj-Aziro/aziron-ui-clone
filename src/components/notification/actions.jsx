import {
  executeAction,
  markNotificationRead,
  selectPendingActions,
} from '@/redux/slices/notificationSlice';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';
import { cn } from '@/lib/utils';
import { Check, ChevronRight, Clock3, ExternalLink, Loader2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import PropTypes from 'prop-types';

const FLOW_ACTION_TYPES = new Set(['approve_flow', 'reject_flow']);

const notificationActionPropType = PropTypes.shape({
  action_payload: PropTypes.object,
  action_type: PropTypes.string,
  label: PropTypes.string,
});

const notificationPropType = PropTypes.shape({
  actions: PropTypes.arrayOf(notificationActionPropType),
  execution_id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  executionId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  is_read: PropTypes.bool,
  node_id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  nodeId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  read_at: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  readAt: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  status: PropTypes.string,
});

const normalizeTargetValue = (value) => String(value || '').trim();

const getNotificationActionTarget = (notification = {}, action = {}) => {
  const payload = action?.action_payload || {};

  return {
    executionId: normalizeTargetValue(
      payload.execution_id ||
        payload.executionId ||
        notification?.execution_id ||
        notification?.executionId
    ),
    nodeId: normalizeTargetValue(
      payload.node_id || payload.nodeId || notification?.node_id || notification?.nodeId
    ),
  };
};

const getNotificationApprovalTargets = (notification = {}) => {
  const targets = [getNotificationActionTarget(notification)];

  (notification.actions || []).forEach((action) => {
    targets.push(getNotificationActionTarget(notification, action));
  });

  return targets.filter(({ executionId, nodeId }) => executionId || nodeId);
};

const matchesApprovalTarget = (candidate = {}, target = {}) => {
  const candidateExecutionId = normalizeTargetValue(candidate?.executionId);
  const candidateNodeId = normalizeTargetValue(candidate?.nodeId);

  if (target.executionId && candidateExecutionId !== target.executionId) {
    return false;
  }

  if (target.nodeId && candidateNodeId !== target.nodeId) {
    return false;
  }

  return Boolean(target.executionId || target.nodeId);
};

const ACTION_TYPE_STYLES = {
  success:
    'border border-transparent bg-[#22c55e] text-white hover:bg-[#16a34a] dark:bg-[#22c55e] dark:text-white dark:hover:bg-[#16a34a]',
  danger:
    'border border-[#ef4444] bg-white text-[#ef4444] hover:bg-[#fef2f2] dark:bg-[#1e293b] dark:text-[#fca5a5] dark:hover:bg-[#7f1d1d]',
  warning:
    'border border-[#f59e0b] bg-white text-[#d97706] hover:bg-[#fff7ed] dark:bg-[#1e293b] dark:text-[#fdba74] dark:hover:bg-[#78350f]',
  info: 'border border-[#2563eb] bg-white text-[#2563eb] hover:bg-[#eff6ff] dark:bg-[#1e293b] dark:text-[#60a5fa] dark:hover:bg-[#1e3a8a]',
  default:
    'border border-[#cbd5e1] bg-white text-[#475569] hover:bg-[#f8fafc] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#cbd5e1] dark:hover:bg-[#0f172a]',
};

function getActionVisualType(action) {
  switch (action.action_type) {
    case 'approve_flow':
    case 'rotate_vault':
      return 'success';
    case 'reject_flow':
      return 'danger';
    case 'snooze':
      return 'warning';
    case 'external_url':
      return 'info';
    default:
      return 'default';
  }
}

function getActionIcon(actionType) {
  switch (actionType) {
    case 'approve_flow':
    case 'rotate_vault':
      return Check;
    case 'reject_flow':
      return X;
    case 'snooze':
      return Clock3;
    case 'external_url':
      return ExternalLink;
    default:
      return ChevronRight;
  }
}

function hasUsableActions(notification = {}) {
  if (String(notification?.status || '').toLowerCase() === 'actioned') {
    return false;
  }

  return (notification.actions || []).some((action) => action?.action_type !== 'dismiss');
}

export function NotificationActions({ notification, expanded = false }) {
  const { t } = useTranslation('notifications');
  const dispatch = useAppDispatch();
  const pendingActions = useAppSelector(selectPendingActions);
  const approvalTargets = getNotificationApprovalTargets(notification);
  const matchingFlowApprovalState = useAppSelector((state) => {
    const agentChats = state.chat?.agentChats || {};

    return Object.values(agentChats).find((agentState) => {
      const flowExecution = agentState?.flowExecution || {};
      const awaitingApproval = flowExecution.awaitingApproval || {};
      const approvalActionPending = flowExecution.approvalActionPending || {};

      return approvalTargets.some(
        (target) =>
          matchesApprovalTarget(awaitingApproval, target) ||
          matchesApprovalTarget(approvalActionPending, target)
      );
    })?.flowExecution;
  });

  const visibleActions = hasUsableActions(notification)
    ? (notification.actions || []).filter((action) => action?.action_type !== 'dismiss')
    : [];
  const hasActions = visibleActions.length > 0;
  const isUnread =
    typeof notification?.is_read === 'boolean'
      ? !notification.is_read
      : !(notification?.read_at || notification?.readAt);

  if (!hasActions && !isUnread) {
    return null;
  }

  return (
    <div className="mt-3 flex items-start justify-between gap-3">
      <div
        className={cn(
          'overflow-hidden transition-all duration-200',
          expanded && hasActions ? 'max-w-full opacity-100' : 'max-w-0 opacity-0'
        )}
      >
        {hasActions && (
          <div className="flex flex-wrap items-center gap-2">
            {visibleActions.map((action) => {
              const actionType = action.action_type;
              const key = `${notification.id}:${actionType}`;
              const status = pendingActions[key];
              const isLoading = status === 'loading';
              const isError = status === 'error';
              const isFlowApprovalAction = FLOW_ACTION_TYPES.has(actionType);
              const actionTarget = getNotificationActionTarget(notification, action);
              const isMatchingFlowActionPending =
                isFlowApprovalAction &&
                matchesApprovalTarget(
                  matchingFlowApprovalState?.approvalActionPending,
                  actionTarget
                );
              const ActionIcon = getActionIcon(actionType);

              return (
                <button
                  key={actionType}
                  type="button"
                  disabled={isLoading || isMatchingFlowActionPending}
                  onClick={(e) => {
                    e.stopPropagation();
                    dispatch(
                      executeAction({
                        notificationId: notification.id,
                        actionType,
                        payload: action.action_payload || {},
                      })
                    );
                  }}
                  className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-70',
                    ACTION_TYPE_STYLES[getActionVisualType(action)],
                    isError && 'border-[#ef4444] text-[#ef4444]'
                  )}
                >
                  {isLoading || isMatchingFlowActionPending ? (
                    <Loader2 className="size-3 animate-spin" />
                  ) : (
                    <ActionIcon className="size-3" />
                  )}
                  <span>{t(action.label)}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div
        className={cn(
          'ml-auto flex shrink-0 items-center gap-1 transition-opacity',
          expanded || !hasActions ? 'opacity-100' : 'pointer-events-none opacity-0'
        )}
      >
        {isUnread && (
          <button
            type="button"
            aria-label={t('actions.markAsRead')}
            onClick={(e) => {
              e.stopPropagation();
              dispatch(markNotificationRead(notification.id));
            }}
            className="flex size-8 items-center justify-center rounded-full bg-[#f8fafc] text-[#2563eb] transition-colors hover:bg-[#eff6ff] dark:bg-[#0f172a] dark:text-[#60a5fa] dark:hover:bg-[#1e3a8a]"
            title={t('actions.markAsRead')}
          >
            <Check className="size-4" />
          </button>
        )}
      </div>
    </div>
  );
}

NotificationActions.propTypes = {
  expanded: PropTypes.bool,
  notification: notificationPropType.isRequired,
};
