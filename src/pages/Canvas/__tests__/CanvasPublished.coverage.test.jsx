import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

import CanvasPublished from '@/pages/Canvas/CanvasPublished';

// Shared harness: lets each test control the slug param and what getPublished resolves/rejects with.
const H = {
  slug: 'my-dashboard',
  getPublished: vi.fn(),
};

// react-router-dom: only useParams is used.
vi.mock('react-router-dom', () => ({
  useParams: () => ({ slug: H.slug }),
}));

// Canvas service — the page fetches the published spec via getPublished.
vi.mock('@/services/canvasApiService', () => ({
  canvasApi: {
    getPublished: (...args) => H.getPublished(...args),
  },
}));

// Stub the heavy renderer so we can assert it receives the parsed spec.
vi.mock('@/components/canvas/DashboardRenderer', () => ({
  default: ({ spec }) => (
    <div data-testid="dashboard-renderer" data-spec={spec ? JSON.stringify(spec) : 'null'} />
  ),
}));

// lucide-react icons -> tiny stubs.
vi.mock('lucide-react', () => ({
  LayoutDashboard: (props) => <svg data-testid="icon-dashboard" {...props} />,
  Loader2: (props) => <svg data-testid="icon-loader" {...props} />,
}));

beforeEach(() => {
  vi.clearAllMocks();
  H.slug = 'my-dashboard';
  H.getPublished = vi.fn();
});

describe('CanvasPublished', () => {
  it('shows the loading state while the request is pending', () => {
    // Never-resolving promise keeps status at 'loading'.
    H.getPublished.mockReturnValue(new Promise(() => {}));

    render(<CanvasPublished />);

    expect(screen.getByText(/Loading dashboard/i)).toBeInTheDocument();
    expect(screen.getByTestId('icon-loader')).toBeInTheDocument();
    expect(H.getPublished).toHaveBeenCalledWith('my-dashboard');
  });

  it('renders the dashboard with header metadata and parsed spec on success (res.data shape)', async () => {
    const project = {
      name: 'Sales Overview',
      published_data_at: '2026-01-15T10:00:00Z',
      spec: JSON.stringify({ widgets: ['a', 'b'] }),
    };
    H.getPublished.mockResolvedValue({ data: project });

    render(<CanvasPublished />);

    await waitFor(() => expect(screen.getByText('Sales Overview')).toBeInTheDocument());

    // Published badge + powered-by link present.
    expect(screen.getByText('Published')).toBeInTheDocument();
    const link = screen.getByText(/Powered by Aziron Canvas/i);
    expect(link.closest('a')).toHaveAttribute('href', '/');

    // published_data_at branch renders the "Data as of" line.
    expect(screen.getByText(/Data as of/i)).toBeInTheDocument();

    // Spec was a JSON string -> parsed into an object and handed to the renderer.
    const renderer = screen.getByTestId('dashboard-renderer');
    expect(renderer).toHaveAttribute('data-spec', JSON.stringify({ widgets: ['a', 'b'] }));
  });

  it('uses the raw response when there is no .data, falls back name, and skips data-as-of', async () => {
    // res without `.data` -> project = res itself. No name -> "Published dashboard".
    // No published_data_at -> the "Data as of" line is omitted.
    // spec is already an object -> parseSpec returns it as-is.
    H.getPublished.mockResolvedValue({ spec: { kind: 'grid' } });

    render(<CanvasPublished />);

    await waitFor(() => expect(screen.getByText('Published dashboard')).toBeInTheDocument());

    expect(screen.queryByText(/Data as of/i)).not.toBeInTheDocument();

    const renderer = screen.getByTestId('dashboard-renderer');
    expect(renderer).toHaveAttribute('data-spec', JSON.stringify({ kind: 'grid' }));
  });

  it('passes null spec to the renderer when project has no spec', async () => {
    H.getPublished.mockResolvedValue({ data: { name: 'No Spec', spec: null } });

    render(<CanvasPublished />);

    await waitFor(() => expect(screen.getByText('No Spec')).toBeInTheDocument());

    const renderer = screen.getByTestId('dashboard-renderer');
    expect(renderer).toHaveAttribute('data-spec', 'null');
  });

  it('passes null spec to the renderer when spec is an invalid JSON string', async () => {
    H.getPublished.mockResolvedValue({ data: { name: 'Bad Spec', spec: '{not json' } });

    render(<CanvasPublished />);

    await waitFor(() => expect(screen.getByText('Bad Spec')).toBeInTheDocument());

    // parseSpec catches the JSON.parse error and returns null.
    const renderer = screen.getByTestId('dashboard-renderer');
    expect(renderer).toHaveAttribute('data-spec', 'null');
  });

  it('shows the error state when the request rejects', async () => {
    H.getPublished.mockRejectedValue(new Error('boom'));

    render(<CanvasPublished />);

    await waitFor(() =>
      expect(screen.getByText(/This dashboard isn't available/i)).toBeInTheDocument(),
    );
    expect(
      screen.getByText(/The link may be invalid, or the dashboard may have been unpublished/i),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('dashboard-renderer')).not.toBeInTheDocument();
  });

  it('shows the error state when the resolved project is falsy', async () => {
    // Resolves but with no project -> status 'ready' yet !project triggers the error UI.
    H.getPublished.mockResolvedValue(null);

    render(<CanvasPublished />);

    await waitFor(() =>
      expect(screen.getByText(/This dashboard isn't available/i)).toBeInTheDocument(),
    );
  });

  it('does not update state after unmount (active guard) on resolve', async () => {
    let resolveFn;
    H.getPublished.mockReturnValue(
      new Promise((resolve) => {
        resolveFn = resolve;
      }),
    );

    const { unmount } = render(<CanvasPublished />);
    expect(screen.getByText(/Loading dashboard/i)).toBeInTheDocument();

    // Unmount before the promise settles, then resolve — the active=false guard
    // must prevent a state update (no act warning / no crash).
    unmount();
    resolveFn({ data: { name: 'Late', spec: null } });

    // Give the microtask queue a tick to flush the .then callback.
    await Promise.resolve();
    expect(screen.queryByText('Late')).not.toBeInTheDocument();
  });

  it('re-fetches when the slug param changes', async () => {
    H.slug = 'first-slug';
    H.getPublished.mockResolvedValue({ data: { name: 'First', spec: null } });

    const { rerender } = render(<CanvasPublished />);
    await waitFor(() => expect(screen.getByText('First')).toBeInTheDocument());
    expect(H.getPublished).toHaveBeenCalledWith('first-slug');

    H.slug = 'second-slug';
    H.getPublished.mockResolvedValue({ data: { name: 'Second', spec: null } });
    rerender(<CanvasPublished />);

    await waitFor(() => expect(screen.getByText('Second')).toBeInTheDocument());
    expect(H.getPublished).toHaveBeenCalledWith('second-slug');
  });
});
