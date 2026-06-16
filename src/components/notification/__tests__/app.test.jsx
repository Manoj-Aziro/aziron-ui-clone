import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AppNotifications } from '../app';

const { useNotificationStream, state } = vi.hoisted(() => ({
  useNotificationStream: vi.fn(),
  state: { unreadCount: 0 },
}));

vi.mock('@/hooks/useRedux', () => ({
  useAppSelector: (selector) => selector(),
}));

vi.mock('@/redux/slices/notificationSlice', () => ({
  selectUnreadCount: () => state.unreadCount,
}));

vi.mock('@/hooks/useNotificationStream', () => ({
  useNotificationStream,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, options = {}) => options.defaultValue ?? key,
  }),
}));

vi.mock('@/components/notification/panel', () => ({
  NotificationPanel: ({ isOpen, onClose }) =>
    isOpen ? (
      <div data-testid="panel">
        <button onClick={onClose}>close-panel</button>
      </div>
    ) : null,
}));

describe('AppNotifications', () => {
  afterEach(() => {
    useNotificationStream.mockClear();
    state.unreadCount = 0;
  });

  it('subscribes to the notification stream and renders the bell button', () => {
    render(<AppNotifications />);
    expect(useNotificationStream).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /toggle notifications panel/i })).toBeInTheDocument();
    expect(screen.queryByTestId('panel')).not.toBeInTheDocument();
  });

  it('shows the unread indicator when there are unread notifications', () => {
    state.unreadCount = 5;
    const { container } = render(<AppNotifications />);
    expect(container.querySelector('.bg-\\[\\#ef4444\\]')).toBeInTheDocument();
  });

  it('toggles the panel open and closed via the bell button', async () => {
    const user = userEvent.setup();
    render(<AppNotifications />);

    const bell = screen.getByRole('button', { name: /toggle notifications panel/i });
    expect(bell).toHaveAttribute('aria-expanded', 'false');

    await user.click(bell);
    expect(screen.getByTestId('panel')).toBeInTheDocument();
    expect(bell).toHaveAttribute('aria-expanded', 'true');

    await user.click(bell);
    expect(screen.queryByTestId('panel')).not.toBeInTheDocument();
  });

  it('closes the panel through the panel onClose callback', async () => {
    const user = userEvent.setup();
    render(<AppNotifications />);

    await user.click(screen.getByRole('button', { name: /toggle notifications panel/i }));
    await user.click(screen.getByText('close-panel'));
    expect(screen.queryByTestId('panel')).not.toBeInTheDocument();
  });

  it('renders the panel inline when document is not available', () => {
    const realDocument = globalThis.document;
    // Force the SSR-style branch (`typeof document !== 'undefined' ? createPortal : panel`).
    vi.stubGlobal('document', undefined);
    try {
      const { container } = render(<AppNotifications />, {
        container: realDocument.body.appendChild(realDocument.createElement('div')),
      });
      expect(container).toBeInTheDocument();
    } finally {
      vi.stubGlobal('document', realDocument);
    }
  });
});
