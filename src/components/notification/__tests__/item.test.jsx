import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NotificationItem } from '../item';

const { dispatch, markNotificationRead, dismissNotification, badgeState, visualState, measurementState } =
  vi.hoisted(() => ({
    dispatch: vi.fn(),
    markNotificationRead: vi.fn((id) => ({
      type: 'notifications/markNotificationRead',
      payload: id,
    })),
    dismissNotification: vi.fn((id) => ({
      type: 'notifications/dismissNotification',
      payload: id,
    })),
    badgeState: { show: false, label: '', type: 'info' },
    visualState: { type: 'info' },
    measurementState: {
      scrollHeight: 80,
    },
  }));

vi.mock('@/hooks/useRedux', () => ({
  useAppDispatch: () => dispatch,
}));

vi.mock('@/redux/slices/notificationSlice', () => ({
  markNotificationRead,
  dismissNotification,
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
    security: (props) => <svg {...props} data-testid="notification-icon-security" />,
  },
  NOTIFICATION_TYPE_STYLES: {
    info: {
      accent: '#64748b',
      dot: '#64748b',
      badgeBg: '#64748b',
      avatarBg: '#475569',
      badge: '',
    },
    critical: {
      accent: '#ef4444',
      dot: '#ef4444',
      badgeBg: '#ef4444',
      avatarBg: '#b91c1c',
      badge: '',
    },
  },
  getNotificationDisplayTag: () => ['GENERAL', 'AGENT'],
  getNotificationInitials: () => 'AZ',
  getNotificationVisualType: () => visualState.type,
}));

vi.mock('@/components/notification/time-formatter', () => ({
  formatNotificationTime: () => 'now',
}));

vi.mock('@/components/notification/status-badge', () => ({
  getNotificationStatusBadge: () => badgeState,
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
    dismissNotification.mockClear();
    badgeState.show = false;
    badgeState.label = '';
    badgeState.type = 'info';
    visualState.type = 'info';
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

  it('renders status badge, persistent badge and read dot for a read persistent notification', () => {
    badgeState.show = true;
    badgeState.label = 'INFO';
    badgeState.type = 'info';

    const notification = {
      id: 'notification-read',
      title: 'Read item',
      message: 'A read notification.',
      type: 'info',
      category: 'all',
      is_read: true,
      persistent: true,
      created_at: '2026-04-01T12:00:00Z',
      actions: [],
    };

    render(<NotificationItem notification={notification} />);

    expect(screen.getByText('INFO')).toBeInTheDocument();
    expect(screen.getByText('item.persistent')).toBeInTheDocument();
    // tags rendered
    expect(screen.getByText('GENERAL')).toBeInTheDocument();
  });

  it('animates the unread dot for critical notifications', () => {
    visualState.type = 'critical';

    const notification = {
      id: 'notification-critical',
      title: 'Critical alert',
      message: 'Critical message.',
      type: 'danger',
      priority: 'critical',
      category: 'security',
      is_read: false,
      created_at: '2026-04-01T12:00:00Z',
      actions: [],
    };

    const { container } = render(<NotificationItem notification={notification} />);
    expect(container.querySelector('.animate-pulse')).toBeInTheDocument();
  });

  it('dispatches dismissNotification when the delete button is clicked', async () => {
    const user = userEvent.setup();
    const notification = {
      id: 'notification-delete',
      title: 'Deletable',
      message: 'Delete me.',
      type: 'info',
      category: 'all',
      is_read: true,
      created_at: '2026-04-01T12:00:00Z',
      actions: [],
    };

    render(<NotificationItem notification={notification} />);

    await user.click(screen.getByRole('button', { name: /delete notification/i }));
    expect(dismissNotification).toHaveBeenCalledWith('notification-delete');
    // clicking delete should not also trigger markNotificationRead (already read)
    expect(markNotificationRead).not.toHaveBeenCalled();
  });

  it('supports the controlled selected prop to drive expansion', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const notification = {
      id: 'notification-controlled',
      title: 'Controlled',
      message: 'Controlled message.',
      type: 'info',
      category: 'approvals',
      is_read: false,
      created_at: '2026-04-01T12:00:00Z',
      actions: [{ label: 'Approve', action_type: 'approve_flow', action_payload: {} }],
    };

    const { rerender } = render(
      <NotificationItem notification={notification} selected={false} onSelect={onSelect} />
    );

    const item = screen.getByRole('button', { name: /controlled\. unread/i });
    expect(item).toHaveAttribute('aria-expanded', 'false');

    await user.click(item);
    expect(onSelect).toHaveBeenCalledWith('notification-controlled');

    rerender(
      <NotificationItem notification={notification} selected onSelect={onSelect} />
    );
    expect(screen.getByTestId('notification-actions')).toBeInTheDocument();
  });

  it('toggles selection off when a controlled item is clicked while expanded', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const notification = {
      id: 'notification-toggle',
      title: 'Toggle',
      message: 'Toggle message.',
      type: 'info',
      category: 'approvals',
      read_at: '2026-04-01T12:00:00Z',
      created_at: '2026-04-01T12:00:00Z',
      actions: [{ label: 'Approve', action_type: 'approve_flow', action_payload: {} }],
    };

    render(<NotificationItem notification={notification} selected onSelect={onSelect} />);

    const item = screen.getByRole('button', { name: /toggle\. read/i });
    await user.click(item);
    expect(onSelect).toHaveBeenCalledWith(null);
    // already read, so markNotificationRead should not fire
    expect(markNotificationRead).not.toHaveBeenCalled();
  });

  it('falls back to security display type when category is security and type is empty', () => {
    visualState.type = 'info';
    const notification = {
      id: 'notification-security',
      title: 'Sec',
      message: 'Security message.',
      category: 'security',
      is_read: false,
      created_at: '2026-04-01T12:00:00Z',
      actions: [],
    };

    render(<NotificationItem notification={notification} />);
    expect(screen.getByTestId('notification-icon-security')).toBeInTheDocument();
  });

  it('expands via keyboard Enter key', async () => {
    const user = userEvent.setup();
    const notification = {
      id: 'notification-keyboard',
      title: 'Keyboard',
      message: 'Keyboard message.',
      type: 'info',
      category: 'all',
      is_read: false,
      created_at: '2026-04-01T12:00:00Z',
      actions: [{ label: 'Review', action_type: 'external_url', action_payload: {} }],
    };

    render(<NotificationItem notification={notification} />);
    const item = screen.getByRole('button', { name: /keyboard\. unread/i });
    item.focus();
    await user.keyboard('{Enter}');
    expect(item).toHaveAttribute('aria-expanded', 'true');
  });
});
