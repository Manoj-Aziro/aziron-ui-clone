import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NotificationItem } from '../item';

const { dispatch, markNotificationRead, measurementState } = vi.hoisted(() => ({
  dispatch: vi.fn(),
  markNotificationRead: vi.fn((id) => ({
    type: 'notifications/markNotificationRead',
    payload: id,
  })),
  measurementState: {
    scrollHeight: 80,
  },
}));

vi.mock('@/hooks/useRedux', () => ({
  useAppDispatch: () => dispatch,
}));

vi.mock('@/redux/slices/notificationSlice', () => ({
  markNotificationRead,
}));

vi.mock('@/components/notification/actions', () => ({
  NotificationActions: ({ expanded }) => (
    <div data-testid="notification-actions" data-expanded={expanded ? 'true' : 'false'}>
      Actions
    </div>
  ),
}));

vi.mock('@/components/notification/constants', () => ({
  NOTIFICATION_ICONS: {
    info: (props) => <svg {...props} data-testid="notification-icon" />,
  },
  NOTIFICATION_TYPE_STYLES: {
    info: {
      accent: '#64748b',
      dot: '#64748b',
      badgeBg: '#64748b',
      avatarBg: '#475569',
      badge: '',
    },
  },
  getNotificationDisplayTag: () => ['GENERAL', 'AGENT'],
  getNotificationInitials: () => 'AZ',
  getNotificationVisualType: () => 'info',
}));

vi.mock('@/components/notification/time-formatter', () => ({
  formatNotificationTime: () => 'now',
}));

vi.mock('@/components/notification/status-badge', () => ({
  getNotificationStatusBadge: () => ({ show: false, label: '' }),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, options = {}) => {
      if (key === 'item.status.unread') return 'Unread';
      if (key === 'item.status.read') return 'Read';
      if (key === 'item.ariaLabel') return `${options.title}. ${options.status}`;
      if (key === 'time.now') return 'now';
      if (key === 'time.agoShort') return `${options.value} ago`;

      return options.defaultValue ?? key;
    },
  }),
}));

vi.mock('next-themes', () => ({
  useTheme: () => ({ resolvedTheme: 'light' }),
}));

describe('NotificationItem', () => {
  beforeEach(() => {
    dispatch.mockClear();
    markNotificationRead.mockClear();
    measurementState.scrollHeight = 80;

    const originalGetComputedStyle = window.getComputedStyle.bind(window);

    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
      const styles = originalGetComputedStyle(element);

      return {
        ...styles,
        lineHeight: '20px',
        getPropertyValue: (property) => {
          if (property === 'line-height') {
            return '20px';
          }

          return styles.getPropertyValue(property);
        },
      };
    });

    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,
      get() {
        return measurementState.scrollHeight;
      },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('expands actions only when clicking an item and keeps the message truncated', async () => {
    const user = userEvent.setup();
    const notification = {
      id: 'notification-1',
      title: 'Build finished',
      message:
        'This is a long notification message that should remain truncated even when the row is expanded.',
      type: 'info',
      category: 'all',
      status: 'unread',
      created_at: '2026-04-01T12:00:00Z',
      actions: [{ label: 'Review', action_type: 'external_url', action_payload: {} }],
    };

    render(<NotificationItem notification={notification} />);

    const item = screen.getByRole('button', { name: /build finished\. unread/i });
    const message = screen.getByText(notification.message);
    const messageContainer = message.closest('.line-clamp-3');

    await waitFor(() => {
      expect(messageContainer).toHaveClass('line-clamp-3');
    });

    await user.click(item);

    expect(markNotificationRead).toHaveBeenCalledWith(notification.id);
    expect(dispatch).toHaveBeenCalledWith({
      type: 'notifications/markNotificationRead',
      payload: notification.id,
    });
    expect(messageContainer).toHaveClass('line-clamp-3');
    expect(item).toHaveAttribute('aria-expanded', 'true');

    await user.click(item);

    expect(messageContainer).toHaveClass('line-clamp-3');
    expect(item).toHaveAttribute('aria-expanded', 'false');
  });

  it('does not expand when a notification has no actions', async () => {
    const user = userEvent.setup();

    const notification = {
      id: 'notification-2',
      title: 'Short update',
      message:
        'This is another long notification message that should stay truncated with no expandable actions.',
      type: 'info',
      category: 'all',
      status: 'unread',
      created_at: '2026-04-01T12:00:00Z',
      actions: [],
    };

    render(<NotificationItem notification={notification} />);

    const item = screen.getByRole('button', { name: /short update\. unread/i });
    const message = screen.getByText(notification.message);
    const messageContainer = message.closest('.line-clamp-3');

    await waitFor(() => {
      expect(messageContainer).toHaveClass('line-clamp-3');
    });

    await user.click(item);

    expect(markNotificationRead).toHaveBeenCalledWith(notification.id);
    expect(messageContainer).toHaveClass('line-clamp-3');
    expect(item).not.toHaveAttribute('aria-expanded');
  });

  it('does not expand when a notification is already actioned', async () => {
    const user = userEvent.setup();

    const notification = {
      id: 'notification-3',
      title: 'Approval required',
      message: 'The approval was already handled.',
      type: 'info',
      category: 'approvals',
      status: 'actioned',
      created_at: '2026-04-01T12:00:00Z',
      actions: [{ label: 'Approve', action_type: 'approve_flow', action_payload: {} }],
    };

    render(<NotificationItem notification={notification} />);

    const item = screen.getByRole('button', { name: /approval required\. unread/i });

    await user.click(item);

    expect(item).not.toHaveAttribute('aria-expanded');
    expect(screen.queryByTestId('notification-actions')).not.toBeInTheDocument();
  });
});
