import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// --- Mocks -----------------------------------------------------------------

vi.mock('@/assets/svg/onedrive-icon.svg', () => ({ default: 'onedrive-icon.svg' }));

const mockDispatch = vi.fn();
let mockState = { kHub: { cloudConnections: [] } };

vi.mock('react-redux', () => ({
  useDispatch: () => mockDispatch,
  useSelector: (selector) => selector(mockState),
}));

const startMicrosoftConnection = vi.fn();
const fetchMicrosoftConnections = vi.fn();

vi.mock('@/lib/appConnections', () => ({
  startMicrosoftConnection: (...args) => startMicrosoftConnection(...args),
  fetchMicrosoftConnections: (...args) => fetchMicrosoftConnections(...args),
}));

const toastError = vi.fn();
vi.mock('sonner', () => ({
  toast: { error: (...args) => toastError(...args) },
}));

// Redux slice action creators -> identifiable action objects.
vi.mock('@/redux/slices/kHubSlice', () => ({
  setSelectedConnection: (payload) => ({ type: 'setSelectedConnection', payload }),
  setTabValue: (payload) => ({ type: 'setTabValue', payload }),
  setCloudConnections: (payload) => ({ type: 'setCloudConnections', payload }),
}));

vi.mock('../kh-footer', () => ({
  default: ({ hideNext }) => <div data-testid="kh-footer">footer:{String(hideNext)}</div>,
}));

vi.mock('../utils', () => ({
  formatToDDMMYYYY: (input) => `fmt(${input})`,
}));

// Import after mocks are registered.
import KhConnectionsList from '../KhConnectionsList';

beforeEach(() => {
  mockState = { kHub: { cloudConnections: [] } };
  startMicrosoftConnection.mockReset();
  fetchMicrosoftConnections.mockReset();
  toastError.mockReset();
  mockDispatch.mockReset();
});

// --- Empty-state branch ----------------------------------------------------

describe('KhConnectionsList - empty state', () => {
  it('renders empty-state prompt and footer with hideNext', () => {
    render(<KhConnectionsList />);

    expect(
      screen.getByText('Select a OneDrive connection to browse files')
    ).toBeInTheDocument();
    expect(screen.getByText('No OneDrive connections yet.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Connect OneDrive' })).toBeInTheDocument();
    expect(screen.getByTestId('kh-footer')).toHaveTextContent('footer:true');
  });

  it('navigates to returned auth URL when adding a connection succeeds', async () => {
    startMicrosoftConnection.mockResolvedValue('https://login.microsoft.example/auth');

    // window.location.href is assigned; replace with a writable stub.
    const originalLocation = window.location;
    delete window.location;
    window.location = { href: '' };

    render(<KhConnectionsList />);
    fireEvent.click(screen.getByRole('button', { name: 'Connect OneDrive' }));

    await waitFor(() => {
      expect(window.location.href).toBe('https://login.microsoft.example/auth');
    });
    expect(toastError).not.toHaveBeenCalled();

    window.location = originalLocation;
  });

  it('shows an error toast when starting a connection rejects', async () => {
    startMicrosoftConnection.mockRejectedValue(new Error('boom'));

    render(<KhConnectionsList />);
    fireEvent.click(screen.getByRole('button', { name: 'Connect OneDrive' }));

    await waitFor(() => {
      expect(toastError).toHaveBeenCalledWith('Failed to start OneDrive connection');
    });
  });
});

// --- Populated-state branch ------------------------------------------------

describe('KhConnectionsList - with connections', () => {
  const connections = [
    { id: 'c1', account_email: 'user@example.com', created_at: '2026-01-02' },
    { id: 'c2', created_at: '2026-02-03' }, // no account_email -> fallback "OneDrive"
  ];

  beforeEach(() => {
    mockState = { kHub: { cloudConnections: connections } };
  });

  it('renders a button per connection with email and formatted date', () => {
    render(<KhConnectionsList />);

    expect(screen.getByText('user@example.com connection')).toBeInTheDocument();
    expect(screen.getByText('OneDrive connection')).toBeInTheDocument();
    expect(screen.getByText('Connected fmt(2026-01-02)')).toBeInTheDocument();
    expect(screen.getByText('Connected fmt(2026-02-03)')).toBeInTheDocument();

    expect(screen.getByText('+ Add Another Connection')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeInTheDocument();
  });

  it('selects a connection and switches to the cloud-files tab', () => {
    render(<KhConnectionsList />);

    fireEvent.click(screen.getByText('user@example.com connection'));

    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'setSelectedConnection',
      payload: connections[0],
    });
    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'setTabValue',
      payload: 'cloud-files',
    });
  });

  it('adds another connection from the populated state', async () => {
    startMicrosoftConnection.mockResolvedValue('https://login.microsoft.example/again');

    const originalLocation = window.location;
    delete window.location;
    window.location = { href: '' };

    render(<KhConnectionsList />);
    fireEvent.click(screen.getByText('+ Add Another Connection'));

    await waitFor(() => {
      expect(window.location.href).toBe('https://login.microsoft.example/again');
    });

    window.location = originalLocation;
  });

  it('refreshes connections and dispatches the new list', async () => {
    const refreshed = [{ id: 'c3', created_at: '2026-03-04' }];
    fetchMicrosoftConnections.mockResolvedValue(refreshed);

    render(<KhConnectionsList />);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));

    await waitFor(() => {
      expect(mockDispatch).toHaveBeenCalledWith({
        type: 'setCloudConnections',
        payload: refreshed,
      });
    });
    expect(toastError).not.toHaveBeenCalled();
  });

  it('shows an error toast when refresh rejects', async () => {
    fetchMicrosoftConnections.mockRejectedValue(new Error('network'));

    render(<KhConnectionsList />);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));

    await waitFor(() => {
      expect(toastError).toHaveBeenCalledWith('Failed to refresh connections');
    });
  });
});
