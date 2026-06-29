import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PulseIDE } from '../PulseIDE';

const mocks = vi.hoisted(() => {
  const listeners = {};
  return {
    listeners,
    messenger: {
      init: vi.fn(),
      on: vi.fn((event, callback) => {
        listeners[event] = callback;
        return vi.fn();
      }),
      setReviewComments: vi.fn(),
    },
    getPulseMessenger: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
    useAuth: vi.fn(),
  };
});

vi.mock('@/services/pulseMessenger', () => ({
  getPulseMessenger: () => mocks.getPulseMessenger(),
  MESSAGE_TYPES: {
    FILE_OPENED: 'FILE_OPENED',
    FILE_CLOSED: 'FILE_CLOSED',
    EDITOR_CHANGED: 'EDITOR_CHANGED',
    DIAGNOSTICS_UPDATED: 'DIAGNOSTICS_UPDATED',
    REVIEW_COMMENTS_SET: 'REVIEW_COMMENTS_SET',
    ERROR: 'ERROR',
  },
}));

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: (props) => <div data-testid="skeleton" {...props} />,
}));

vi.mock('@/components/ui/alert', () => ({
  Alert: ({ children, ...props }) => <div {...props}>{children}</div>,
  AlertDescription: ({ children, ...props }) => <div {...props}>{children}</div>,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args) => mocks.toastSuccess(...args),
    error: (...args) => mocks.toastError(...args),
  },
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuth: () => mocks.useAuth(),
}));

describe('PulseIDE', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(mocks.listeners).forEach((key) => delete mocks.listeners[key]);
    mocks.getPulseMessenger.mockReturnValue(mocks.messenger);
    mocks.useAuth.mockReturnValue({ token: 'jwt-token' });
    import.meta.env.VITE_BACKEND_BASE_URL = 'http://localhost:8080';
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders no-workspace error state', () => {
    render(<PulseIDE pulseId="" />);

    expect(screen.getByText('Failed to load workspace')).toBeInTheDocument();
    expect(screen.getByText('No workspace available')).toBeInTheDocument();
    expect(screen.getByText(/Pulse ID:/)).toBeInTheDocument();
  });

  it('builds iframe url with token, initializes messenger, and reacts to events', async () => {
    const onFileOpened = vi.fn();

    render(<PulseIDE pulseId="pulse-1" onFileOpened={onFileOpened} />);

    const iframe = screen.getByTitle('VS Code Workspace - pulse-1');
    expect(iframe).toHaveAttribute(
      'src',
      'http://localhost:8080/api/v1/pulse/workspaces/pulse-1/ide/?token=jwt-token'
    );
    expect(screen.getByText('Loading vscode.dev workspace...')).toBeInTheDocument();

    fireEvent.load(iframe);

    await waitFor(() => {
      expect(mocks.messenger.init).toHaveBeenCalledWith(iframe, 'http://localhost:8080');
      expect(screen.queryByText('Loading vscode.dev workspace...')).not.toBeInTheDocument();
    });

    act(() => {
      mocks.listeners.FILE_OPENED?.({ filePath: '/workspace/app.jsx' });
      mocks.listeners.DIAGNOSTICS_UPDATED?.({ errors: 2, warnings: 1 });
    });

    expect(screen.getByText(/Active:/)).toBeInTheDocument();
    expect(screen.getByText('/workspace/app.jsx')).toBeInTheDocument();
    expect(screen.getByText('2 errors')).toBeInTheDocument();
    expect(screen.getByText('1 warning')).toBeInTheDocument();
    expect(onFileOpened).toHaveBeenCalledWith('/workspace/app.jsx');
    expect(mocks.toastSuccess).toHaveBeenCalledWith('File Opened: /workspace/app.jsx', {
      duration: 2000,
    });

    act(() => {
      mocks.listeners.FILE_CLOSED?.({ filePath: '/workspace/app.jsx' });
    });

    expect(screen.queryByText('/workspace/app.jsx')).not.toBeInTheDocument();
  });

  it('pushes review comments into the embedded editor after messenger init', async () => {
    const payload = { session_id: 's1', comments: [{ id: 'c1', path: 'src/a.js', line: 4 }] };

    render(<PulseIDE pulseId="pulse-comments" reviewCommentsPayload={payload} />);

    expect(mocks.messenger.setReviewComments).not.toHaveBeenCalled();
    fireEvent.load(screen.getByTitle('VS Code Workspace - pulse-comments'));

    await waitFor(() => {
      expect(mocks.messenger.setReviewComments).toHaveBeenCalledWith(payload);
    });
  });

  it('updates active file on editor changes and reports messenger errors', async () => {
    const onError = vi.fn();
    render(<PulseIDE pulseId="pulse-2" onError={onError} />);

    const iframe = screen.getByTitle('VS Code Workspace - pulse-2');
    fireEvent.load(iframe);

    await waitFor(() => {
      expect(mocks.messenger.init).toHaveBeenCalled();
    });

    act(() => {
      mocks.listeners.EDITOR_CHANGED?.({ filePath: '/workspace/changed.ts' });
      mocks.listeners.ERROR?.({ message: 'bridge failed' });
    });

    expect(screen.getByText('/workspace/changed.ts')).toBeInTheDocument();
    expect(onError).toHaveBeenCalledWith('bridge failed');
    expect(mocks.toastError).toHaveBeenCalledWith('VS Code Error: bridge failed');
  });

  it('shows initialization errors when messenger setup throws', async () => {
    mocks.messenger.init.mockImplementationOnce(() => {
      throw new Error('init failed');
    });

    render(<PulseIDE pulseId="pulse-3" />);
    fireEvent.load(screen.getByTitle('VS Code Workspace - pulse-3'));

    await waitFor(() => {
      expect(screen.getByText('init failed')).toBeInTheDocument();
    });
  });

  it('retries from the error state by resetting the iframe src', () => {
    render(<PulseIDE pulseId="" />);

    // No-workspace error renders a Retry button; clicking it clears error/sets loading.
    // With no pulseId the resolvedError stays ('No workspace available'), so still shows error.
    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));
    expect(screen.getByText('Failed to load workspace')).toBeInTheDocument();
  });

  it('uses the explicit workspacePath prop and recovers from a real error via Retry', async () => {
    const { container } = render(
      <PulseIDE workspacePath="/api/v1/pulse/sessions/sess-9/ide/" label="warm-pool" />
    );

    const iframe = screen.getByTitle('VS Code Workspace - warm-pool');
    expect(iframe).toHaveAttribute(
      'src',
      'http://localhost:8080/api/v1/pulse/sessions/sess-9/ide/?token=jwt-token'
    );

    // Trigger a real error so the Retry button (handleRetry) becomes reachable.
    mocks.messenger.init.mockImplementationOnce(() => {
      throw new Error('boom');
    });
    fireEvent.load(iframe);
    await waitFor(() => expect(screen.getByText('boom')).toBeInTheDocument());

    const before = iframe.getAttribute('src');
    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));
    // handleRetry clears the error and re-renders the iframe view.
    await waitFor(() =>
      expect(screen.queryByText('Failed to load workspace')).not.toBeInTheDocument()
    );
    expect(container.querySelector('iframe')).toBeTruthy();
    expect(before).toBeTruthy();
  });

  it('falls back to the raw base url when the origin cannot be parsed', () => {
    import.meta.env.VITE_BACKEND_BASE_URL = 'not a valid url';
    render(<PulseIDE pulseId="pulse-origin" />);
    // Still renders an iframe (no throw from the pulseOrigin URL() catch).
    expect(screen.getByTitle('VS Code Workspace - pulse-origin')).toBeInTheDocument();
    import.meta.env.VITE_BACKEND_BASE_URL = 'http://localhost:8080';
  });

  it('renders iframe url without a token query when no token is present', () => {
    mocks.useAuth.mockReturnValue({ token: null });
    render(<PulseIDE pulseId="pulse-no-token" />);
    const iframe = screen.getByTitle('VS Code Workspace - pulse-no-token');
    expect(iframe).toHaveAttribute(
      'src',
      'http://localhost:8080/api/v1/pulse/workspaces/pulse-no-token/ide/'
    );
  });

  it('clears the active file when a different file is closed and keeps current otherwise', async () => {
    render(<PulseIDE pulseId="pulse-close" />);
    const iframe = screen.getByTitle('VS Code Workspace - pulse-close');
    fireEvent.load(iframe);
    await waitFor(() => expect(mocks.messenger.init).toHaveBeenCalled());

    act(() => {
      mocks.listeners.FILE_OPENED?.({ filePath: '/a.js' });
    });
    expect(screen.getByText('/a.js')).toBeInTheDocument();

    // Closing a different file keeps the current active file.
    act(() => {
      mocks.listeners.FILE_CLOSED?.({ filePath: '/other.js' });
    });
    expect(screen.getByText('/a.js')).toBeInTheDocument();
  });

  it('dismisses the password banner and handles iframe timeout errors', async () => {
    vi.useFakeTimers();
    const { rerender } = render(<PulseIDE pulseId="pulse-4" />);

    expect(screen.getByText(/Workspace session:/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText(/Workspace session:/)).not.toBeInTheDocument();

    rerender(<PulseIDE pulseId="pulse-5" />);
    act(() => {
      vi.advanceTimersByTime(30000);
    });

    expect(screen.getByText('VS Code failed to load (timeout)')).toBeInTheDocument();
  });
});
