import { render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getPublished: vi.fn(),
  params: { slug: 'my-slug' },
}));

vi.mock('react-router-dom', () => ({
  useParams: () => mocks.params,
}));

vi.mock('@/services/canvasApiService', () => ({
  canvasApi: {
    getPublished: (...a) => mocks.getPublished(...a),
  },
}));

vi.mock('@/components/canvas/DashboardRenderer', () => ({
  default: ({ spec }) => <div data-testid="dashboard-renderer" data-spec={JSON.stringify(spec)} />,
}));

import CanvasPublished from '../CanvasPublished';

describe('CanvasPublished', () => {
  beforeEach(() => {
    mocks.getPublished.mockReset();
    mocks.params = { slug: 'my-slug' };
  });
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('shows the loading state before the request resolves', () => {
    mocks.getPublished.mockReturnValue(new Promise(() => {}));
    const { getByText } = render(<CanvasPublished />);
    expect(getByText(/Loading dashboard/i)).toBeInTheDocument();
  });

  it('renders the error state when the request rejects', async () => {
    mocks.getPublished.mockRejectedValue(new Error('boom'));
    const { getByText } = render(<CanvasPublished />);
    await waitFor(() =>
      expect(getByText(/isn't available/i)).toBeInTheDocument()
    );
  });

  it('renders the error state when no project is returned (null response)', async () => {
    mocks.getPublished.mockResolvedValue(null);
    const { getByText } = render(<CanvasPublished />);
    await waitFor(() =>
      expect(getByText(/isn't available/i)).toBeInTheDocument()
    );
  });

  it('renders a published dashboard from res.data with a string spec and published date', async () => {
    mocks.getPublished.mockResolvedValue({
      data: {
        name: 'Sales Board',
        spec: JSON.stringify({ widgets: [{ type: 'kpi' }] }),
        published_data_at: '2026-01-01T00:00:00Z',
      },
    });
    const { getByText, getByTestId } = render(<CanvasPublished />);
    await waitFor(() => expect(getByText('Sales Board')).toBeInTheDocument());
    expect(getByText('Published')).toBeInTheDocument();
    expect(getByText(/Data as of/i)).toBeInTheDocument();
    const spec = JSON.parse(getByTestId('dashboard-renderer').getAttribute('data-spec'));
    expect(spec.widgets).toHaveLength(1);
  });

  it('falls back to res itself (no .data) and default name, object spec, no date', async () => {
    mocks.getPublished.mockResolvedValue({
      spec: { widgets: [] },
    });
    const { getByText, queryByText } = render(<CanvasPublished />);
    await waitFor(() =>
      expect(getByText('Published dashboard')).toBeInTheDocument()
    );
    expect(queryByText(/Data as of/i)).toBeNull();
  });

  it('handles an unparseable string spec gracefully (parseSpec returns null)', async () => {
    mocks.getPublished.mockResolvedValue({
      data: { name: 'Bad Spec', spec: '{not json' },
    });
    const { getByText, getByTestId } = render(<CanvasPublished />);
    await waitFor(() => expect(getByText('Bad Spec')).toBeInTheDocument());
    expect(getByTestId('dashboard-renderer').getAttribute('data-spec')).toBe('null');
  });

  it('handles a missing spec (parseSpec returns null)', async () => {
    mocks.getPublished.mockResolvedValue({ data: { name: 'No Spec' } });
    const { getByTestId } = render(<CanvasPublished />);
    await waitFor(() => expect(getByTestId('dashboard-renderer')).toBeInTheDocument());
    expect(getByTestId('dashboard-renderer').getAttribute('data-spec')).toBe('null');
  });
});
