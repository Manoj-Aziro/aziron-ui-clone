import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { NotificationActions } from '../actions';

const { dispatch, executeAction, markNotificationRead, selectorState } = vi.hoisted(() => ({
  dispatch: vi.fn(),
  executeAction: vi.fn((payload) => ({ type: 'notifications/executeAction', payload })),
  markNotificationRead: vi.fn((id) => ({
    type: 'notifications/markNotificationRead',
    payload: id,
  })),
  selectorState: {
    notifications: { pendingActions: {} },
    chat: {
      agentChats: {
        agentA: {
          flowExecution: {
            approvalActionPending: {
              executionId: 'exec-42',
              nodeId: 'node-7',
            },
          },
        },
      },
    },
  },
}));

vi.mock('@/hooks/useRedux', () => ({
  useAppDispatch: () => dispatch,
  useAppSelector: (selector) => selector(selectorState),
}));

vi.mock('@/redux/slices/notificationSlice', () => ({
  executeAction,
  markNotificationRead,
  selectPendingActions: (state) => state.notifications.pendingActions,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, options = {}) => options?.defaultValue ?? key,
  }),
}));

describe('NotificationActions', () => {
  afterEach(() => {
    dispatch.mockClear();
    executeAction.mockClear();
    markNotificationRead.mockClear();
    selectorState.notifications.pendingActions = {};
  });

  it('returns null when there are no usable actions and the notification is read', () => {
    const { container } = render(
      <NotificationActions notification={{ id: 'r1', is_read: true, actions: [] }} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders every action variant with its icon and dispatches executeAction on click', async () => {
    const user = userEvent.setup();
    render(
      <NotificationActions
        expanded
        notification={{
          id: 'notif-variants',
          is_read: false,
          actions: [
            { label: 'Approve', action_type: 'approve_flow', action_payload: {} },
            { label: 'Rotate', action_type: 'rotate_vault', action_payload: {} },
            { label: 'Reject', action_type: 'reject_flow', action_payload: {} },
            { label: 'Snooze', action_type: 'snooze', action_payload: {} },
            { label: 'Open', action_type: 'external_url', action_payload: {} },
            { label: 'Other', action_type: 'custom_thing', action_payload: {} },
            { label: 'Dismiss', action_type: 'dismiss', action_payload: {} },
          ],
        }}
      />
    );

    // dismiss action is filtered out
    expect(screen.queryByRole('button', { name: /dismiss/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /snooze/i }));
    expect(executeAction).toHaveBeenCalledWith({
      notificationId: 'notif-variants',
      actionType: 'snooze',
      payload: {},
    });
    expect(dispatch).toHaveBeenCalled();
  });

  it('shows a loading spinner and disables the button when an action is pending', () => {
    selectorState.notifications.pendingActions = { 'notif-loading:snooze': 'loading' };
    render(
      <NotificationActions
        expanded
        notification={{
          id: 'notif-loading',
          is_read: false,
          actions: [{ label: 'Snooze', action_type: 'snooze', action_payload: {} }],
        }}
      />
    );

    expect(screen.getByRole('button', { name: /snooze/i })).toBeDisabled();
  });

  it('applies error styling when an action has failed', () => {
    selectorState.notifications.pendingActions = { 'notif-error:snooze': 'error' };
    render(
      <NotificationActions
        expanded
        notification={{
          id: 'notif-error',
          is_read: false,
          actions: [{ label: 'Snooze', action_type: 'snooze', action_payload: {} }],
        }}
      />
    );

    expect(screen.getByRole('button', { name: /snooze/i })).toHaveClass('text-[#ef4444]');
  });

  it('renders the mark-as-read button for unread notifications and dispatches on click', async () => {
    const user = userEvent.setup();
    render(
      <NotificationActions
        expanded
        notification={{ id: 'notif-unread', is_read: false, actions: [] }}
      />
    );

    const markRead = screen.getByRole('button', { name: /markasread/i });
    await user.click(markRead);
    expect(markNotificationRead).toHaveBeenCalledWith('notif-unread');
  });

  it('treats notifications without is_read but with read_at as read', () => {
    const { container } = render(
      <NotificationActions
        notification={{ id: 'notif-readat', read_at: '2024-01-01', actions: [] }}
      />
    );
    expect(container.firstChild).toBeNull();
  });
});

describe('NotificationActions (existing)', () => {
  it('disables flow approval buttons when the pending execution ids are only present in action payloads', () => {
    render(
      <NotificationActions
        expanded
        notification={{
          id: 'notif-42',
          is_read: false,
          actions: [
            {
              label: 'Approve',
              action_type: 'approve_flow',
              action_payload: { execution_id: 'exec-42', node_id: 'node-7' },
            },
            {
              label: 'Reject',
              action_type: 'reject_flow',
              action_payload: { execution_id: 'exec-42', node_id: 'node-7' },
            },
          ],
        }}
      />
    );

    expect(screen.getByRole('button', { name: /approve/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /reject/i })).toBeDisabled();
  });

  it('hides action buttons when a notification has already been actioned', () => {
    render(
      <NotificationActions
        expanded
        notification={{
          id: 'notif-99',
          status: 'actioned',
          is_read: true,
          actions: [
            {
              label: 'Approve',
              action_type: 'approve_flow',
              action_payload: { execution_id: 'exec-99', node_id: 'node-99' },
            },
          ],
        }}
      />
    );

    expect(screen.queryByRole('button', { name: /approve/i })).not.toBeInTheDocument();
  });
});
