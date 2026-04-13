import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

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

describe('NotificationActions', () => {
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
