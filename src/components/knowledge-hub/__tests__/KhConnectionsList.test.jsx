import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import KhConnectionsList from '../KhConnectionsList';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  selectorState: { cloudConnections: [] },
  startMicrosoftConnection: vi.fn(),
  fetchMicrosoftConnections: vi.fn(),
  toastError: vi.fn(),
  setSelectedConnection: vi.fn((c) => ({ type: 'setSelectedConnection', payload: c })),
  setTabValue: vi.fn((v) => ({ type: 'setTabValue', payload: v })),
  setCloudConnections: vi.fn((c) => ({ type: 'setCloudConnections', payload: c })),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector({ kHub: mocks.selectorState }),
}));

vi.mock('@/lib/appConnections', () => ({
  startMicrosoftConnection: (...args) => mocks.startMicrosoftConnection(...args),
  fetchMicrosoftConnections: (...args) => mocks.fetchMicrosoftConnections(...args),
}));

vi.mock('sonner', () => ({
  toast: { error: (...args) => mocks.toastError(...args) },
}));

vi.mock('@/redux/slices/kHubSlice', () => ({
  setSelectedConnection: (...args) => mocks.setSelectedConnection(...args),
  setTabValue: (...args) => mocks.setTabValue(...args),
  setCloudConnections: (...args) => mocks.setCloudConnections(...args),
}));

vi.mock('../kh-footer', () => ({ default: () => <div>FooterMock</div> }));

vi.mock('../comp/const', () => ({}));

vi.mock('../utils', () => ({
  formatToDDMMYYYY: () => '01/01/2026',
}));

vi.mock('@/components/ui/flex', () => ({
  default: ({ children }) => <div>{children}</div>,
}));

describe('KhConnectionsList', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.selectorState = { cloudConnections: [] };
    // jsdom doesn't implement navigation; stub the setter.
    delete window.location;
    window.location = { href: '' };
  });

  it('renders empty state and triggers add connection', async () => {
    mocks.startMicrosoftConnection.mockResolvedValue('https://login.microsoft');
    render(<KhConnectionsList />);

    expect(screen.getByText('No OneDrive connections yet.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Connect OneDrive/i }));

    await waitFor(() => {
      expect(mocks.startMicrosoftConnection).toHaveBeenCalled();
    });
  });

  it('shows error toast when add connection fails', async () => {
    mocks.startMicrosoftConnection.mockRejectedValue(new Error('boom'));
    render(<KhConnectionsList />);

    fireEvent.click(screen.getByRole('button', { name: /Connect OneDrive/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to start OneDrive connection');
    });
  });

  it('renders a list of connections and selects one', () => {
    mocks.selectorState = {
      cloudConnections: [
        { id: 'c1', account_email: 'a@x.com', created_at: '2026-01-01' },
        { id: 'c2', account_email: '', created_at: '2026-01-02' },
      ],
    };
    render(<KhConnectionsList />);

    expect(screen.getByText(/a@x.com connection/)).toBeInTheDocument();
    fireEvent.click(screen.getByText(/a@x.com connection/));
    expect(mocks.setSelectedConnection).toHaveBeenCalled();
    expect(mocks.setTabValue).toHaveBeenCalledWith('cloud-files');
  });

  it('refreshes connections successfully', async () => {
    mocks.selectorState = {
      cloudConnections: [{ id: 'c1', account_email: 'a@x.com', created_at: '2026-01-01' }],
    };
    mocks.fetchMicrosoftConnections.mockResolvedValue([{ id: 'c3' }]);
    render(<KhConnectionsList />);

    fireEvent.click(screen.getByRole('button', { name: /Refresh/i }));

    await waitFor(() => {
      expect(mocks.setCloudConnections).toHaveBeenCalledWith([{ id: 'c3' }]);
    });
  });

  it('shows error toast when refresh fails', async () => {
    mocks.selectorState = {
      cloudConnections: [{ id: 'c1', account_email: 'a@x.com', created_at: '2026-01-01' }],
    };
    mocks.fetchMicrosoftConnections.mockRejectedValue(new Error('boom'));
    render(<KhConnectionsList />);

    fireEvent.click(screen.getByRole('button', { name: /Refresh/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to refresh connections');
    });
  });
});
