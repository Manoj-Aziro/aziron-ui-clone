import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DefaultCoverageSection } from '../DefaultCoverageSection';
import { fetchDefaultCoverage, updateDefaultCoverage } from '../api-default-coverage';

vi.mock('../api-default-coverage', () => ({
  fetchDefaultCoverage: vi.fn(),
  updateDefaultCoverage: vi.fn(),
}));

vi.mock('lucide-react', () => ({
  ShieldCheck: () => <span data-testid="shield-icon" />,
  X: () => <span data-testid="x-icon" />,
  Save: () => <span data-testid="save-icon" />,
  Edit2: () => <span data-testid="edit-icon" />,
  CheckCircle2: () => <span data-testid="check-icon" />,
  Loader2: () => <span data-testid="loader-icon" />,
}));

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: (props) => <div data-testid="skeleton" {...props} />,
}));

vi.mock('@/components/ui/input', () => ({
  Input: (props) => <input data-testid="sum-insured-input" {...props} />,
}));

function makeClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
}

function renderSection() {
  const client = makeClient();
  const result = render(
    <QueryClientProvider client={client}>
      <DefaultCoverageSection />
    </QueryClientProvider>
  );
  return { ...result, client };
}

describe('DefaultCoverageSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows a loading skeleton while the query is pending', async () => {
    let resolveFetch;
    fetchDefaultCoverage.mockImplementation(
      () => new Promise((resolve) => {
        resolveFetch = resolve;
      })
    );

    renderSection();

    expect(screen.getByTestId('skeleton')).toBeInTheDocument();
    expect(screen.queryByTestId('sum-insured-input')).not.toBeInTheDocument();

    // Resolve so React Query does not warn about an unresolved promise.
    resolveFetch({ sumInsured: 200000 });
    await waitFor(() =>
      expect(screen.getByTestId('sum-insured-input')).toBeInTheDocument()
    );
  });

  it('renders an error state with a working Retry button', async () => {
    fetchDefaultCoverage.mockRejectedValueOnce(new Error('boom'));

    renderSection();

    expect(await screen.findByText('Failed to load')).toBeInTheDocument();

    // Retry triggers a refetch; make the next attempt succeed.
    fetchDefaultCoverage.mockResolvedValueOnce({ sumInsured: 150000 });
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() =>
      expect(screen.getByTestId('sum-insured-input')).toBeInTheDocument()
    );
    expect(fetchDefaultCoverage).toHaveBeenCalledTimes(2);
  });

  it('renders the form with fetched data and the input disabled in view mode', async () => {
    fetchDefaultCoverage.mockResolvedValue({ sumInsured: 200000 });

    renderSection();

    const input = await screen.findByTestId('sum-insured-input');
    expect(input).toBeDisabled();
    await waitFor(() => expect(input.value).toBe('200000'));
    expect(screen.getByRole('button', { name: 'Edit default coverage' })).toBeInTheDocument();
    expect(screen.getByText('Default coverage for missed enrollments')).toBeInTheDocument();
  });

  it('enables editing when the Edit button is clicked', async () => {
    fetchDefaultCoverage.mockResolvedValue({ sumInsured: 200000 });

    renderSection();

    await screen.findByTestId('sum-insured-input');
    fireEvent.click(screen.getByRole('button', { name: 'Edit default coverage' }));

    expect(screen.getByTestId('sum-insured-input')).not.toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Edit default coverage' })
    ).not.toBeInTheDocument();
  });

  it('cancels editing and resets back to view mode', async () => {
    fetchDefaultCoverage.mockResolvedValue({ sumInsured: 200000 });

    renderSection();

    await screen.findByTestId('sum-insured-input');
    fireEvent.click(screen.getByRole('button', { name: 'Edit default coverage' }));

    const input = screen.getByTestId('sum-insured-input');
    fireEvent.change(input, { target: { value: '999999' } });
    expect(input.value).toBe('999999');

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    // Back to view mode with the original value restored.
    expect(screen.getByRole('button', { name: 'Edit default coverage' })).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByTestId('sum-insured-input').value).toBe('200000')
    );
    expect(screen.getByTestId('sum-insured-input')).toBeDisabled();
  });

  it('saves edited values, exits edit mode, and shows the saved indicator', async () => {
    vi.useFakeTimers();
    fetchDefaultCoverage.mockResolvedValue({ sumInsured: 200000 });
    updateDefaultCoverage.mockResolvedValue({ sumInsured: 300000 });

    renderSection();

    // Drive timers to flush the resolved query.
    await vi.waitFor(() => {
      expect(screen.getByTestId('sum-insured-input')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Edit default coverage' }));
    const input = screen.getByTestId('sum-insured-input');
    fireEvent.change(input, { target: { value: '300000' } });

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await vi.waitFor(() => {
      expect(updateDefaultCoverage).toHaveBeenCalled();
    });
    // react-query passes the mutation context as a second arg; assert only the
    // form values that our handler forwards.
    expect(updateDefaultCoverage.mock.calls[0][0]).toEqual(
      expect.objectContaining({ sumInsured: '300000' })
    );

    // After success we exit edit mode and surface the saved checkmark.
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Edit default coverage' })).toBeInTheDocument();
    });
    expect(screen.getByTestId('check-icon')).toBeInTheDocument();

    // The saved indicator disappears after the timeout fires.
    vi.advanceTimersByTime(2600);
    await vi.waitFor(() => {
      expect(screen.queryByTestId('check-icon')).not.toBeInTheDocument();
    });

    vi.useRealTimers();
  });

  it('disables Save/Cancel and shows a loader while the mutation is pending', async () => {
    fetchDefaultCoverage.mockResolvedValue({ sumInsured: 200000 });
    let resolveUpdate;
    updateDefaultCoverage.mockImplementation(
      () => new Promise((resolve) => {
        resolveUpdate = resolve;
      })
    );

    renderSection();

    await screen.findByTestId('sum-insured-input');
    fireEvent.click(screen.getByRole('button', { name: 'Edit default coverage' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(screen.getByTestId('loader-icon')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

    // Resolve to clean up.
    resolveUpdate({ sumInsured: 200000 });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Edit default coverage' })).toBeInTheDocument()
    );
  });
});
