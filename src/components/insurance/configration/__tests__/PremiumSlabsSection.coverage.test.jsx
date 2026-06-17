import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PremiumSlabsSection } from '../PremiumSlabsSection';
import { fetchPremiumSlabs, updatePremiumSlabs } from '../api-premium-slabs';

vi.mock('../api-premium-slabs', () => ({
  fetchPremiumSlabs: vi.fn(),
  updatePremiumSlabs: vi.fn(),
}));

vi.mock('lucide-react', () => ({
  FileSpreadsheet: () => <span data-testid="icon-file" />,
  Plus: () => <span data-testid="icon-plus" />,
  Edit2: () => <span data-testid="icon-edit" />,
  Trash2: () => <span data-testid="icon-trash" />,
  X: () => <span data-testid="icon-x" />,
  Check: () => <span data-testid="icon-check" />,
}));

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: (props) => <div data-testid="skeleton" {...props} />,
}));

const SLABS = [
  { id: 1, ageFrom: 18, ageTo: 30, premium: 12000 },
  { id: 2, ageFrom: 31, ageTo: 45, premium: 24000 },
];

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
      <PremiumSlabsSection />
    </QueryClientProvider>
  );
  return { ...result, client };
}

describe('PremiumSlabsSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows loading skeletons while the query is pending and hides the Add button', async () => {
    let resolveFetch;
    fetchPremiumSlabs.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        })
    );

    renderSection();

    // 5 skeleton rows x 3 cells = 15 skeletons.
    expect(screen.getAllByTestId('skeleton').length).toBe(15);
    // Add button is hidden while loading.
    expect(screen.queryByRole('button', { name: /Add age band/ })).not.toBeInTheDocument();

    resolveFetch([]);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Add age band/ })).toBeInTheDocument()
    );
  });

  it('renders an error state with a working Retry button', async () => {
    fetchPremiumSlabs.mockRejectedValueOnce(new Error('kaboom'));

    renderSection();

    expect(await screen.findByText('kaboom')).toBeInTheDocument();
    // No Add button in error state.
    expect(screen.queryByRole('button', { name: /Add age band/ })).not.toBeInTheDocument();

    fetchPremiumSlabs.mockResolvedValueOnce(SLABS);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(screen.getByText('18–30 yrs')).toBeInTheDocument());
    expect(fetchPremiumSlabs).toHaveBeenCalledTimes(2);
  });

  it('falls back to a generic error message when error has no message', async () => {
    // Reject with an object that has no message property.
    fetchPremiumSlabs.mockRejectedValueOnce({});

    renderSection();

    expect(await screen.findByText('Failed to load premium slabs.')).toBeInTheDocument();
  });

  it('renders fetched slabs in view mode with formatted premium', async () => {
    fetchPremiumSlabs.mockResolvedValue(SLABS);

    renderSection();

    expect(await screen.findByText('18–30 yrs')).toBeInTheDocument();
    expect(screen.getByText('31–45 yrs')).toBeInTheDocument();
    // fmtINR output for 12000 — assert the rupee amount appears.
    expect(screen.getByText(/12,000/)).toBeInTheDocument();
    expect(screen.getByText(/24,000/)).toBeInTheDocument();
    expect(
      screen.getByText('All amounts are annual premiums in Indian rupees (INR).')
    ).toBeInTheDocument();
  });

  it('edits a slab and saves the updated values', async () => {
    fetchPremiumSlabs.mockResolvedValue(SLABS);
    updatePremiumSlabs.mockResolvedValue(SLABS);

    renderSection();

    await screen.findByText('18–30 yrs');

    fireEvent.click(screen.getByRole('button', { name: 'Edit age band 18–30' }));

    // Three number inputs become available in the editing row (from, to, premium).
    const inputs = screen.getAllByRole('spinbutton');
    expect(inputs.length).toBe(3);

    // Change the premium (third input).
    fireEvent.change(inputs[0], { target: { value: '19' } });
    fireEvent.change(inputs[1], { target: { value: '29' } });
    fireEvent.change(inputs[2], { target: { value: '15000' } });

    fireEvent.click(screen.getByRole('button', { name: 'Save age band' }));

    await waitFor(() => expect(updatePremiumSlabs).toHaveBeenCalled());
    const sentArg = updatePremiumSlabs.mock.calls[0][0];
    expect(sentArg).toEqual([
      { id: 1, ageFrom: '19', ageTo: '29', premium: '15000' },
      { id: 2, ageFrom: 31, ageTo: 45, premium: 24000 },
    ]);

    // Exits edit mode back to view (editingId reset to null). The query mock
    // still returns the original SLABS, so the row label reflects the refetched
    // data rather than the local draft.
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Edit age band 18–30' })).toBeInTheDocument()
    );
    // No editing inputs remain after exiting edit mode.
    expect(screen.queryByRole('button', { name: 'Save age band' })).not.toBeInTheDocument();
  });

  it('cancels an in-progress edit without mutating', async () => {
    fetchPremiumSlabs.mockResolvedValue(SLABS);

    renderSection();

    await screen.findByText('18–30 yrs');
    fireEvent.click(screen.getByRole('button', { name: 'Edit age band 18–30' }));

    const inputs = screen.getAllByRole('spinbutton');
    fireEvent.change(inputs[2], { target: { value: '99999' } });

    fireEvent.click(screen.getByRole('button', { name: 'Cancel editing' }));

    // Back to view mode, original value restored, no mutation.
    expect(screen.getByText('18–30 yrs')).toBeInTheDocument();
    expect(screen.getByText(/12,000/)).toBeInTheDocument();
    expect(updatePremiumSlabs).not.toHaveBeenCalled();
  });

  it('deletes a slab via the mutation', async () => {
    fetchPremiumSlabs.mockResolvedValue(SLABS);
    updatePremiumSlabs.mockResolvedValue([SLABS[1]]);

    renderSection();

    await screen.findByText('18–30 yrs');
    fireEvent.click(screen.getByRole('button', { name: 'Delete age band 18–30' }));

    await waitFor(() => expect(updatePremiumSlabs).toHaveBeenCalled());
    expect(updatePremiumSlabs.mock.calls[0][0]).toEqual([
      { id: 2, ageFrom: 31, ageTo: 45, premium: 24000 },
    ]);
  });

  it('opens the add row with prefilled age range and adds a new slab', async () => {
    fetchPremiumSlabs.mockResolvedValue(SLABS);
    updatePremiumSlabs.mockResolvedValue(SLABS);

    renderSection();

    await screen.findByText('18–30 yrs');
    fireEvent.click(screen.getByRole('button', { name: /Add age band/ }));

    // The add row prefills ageFrom = maxAgeTo+1 (46) and ageTo = maxAgeTo+10 (55).
    const inputs = screen.getAllByRole('spinbutton');
    expect(inputs.length).toBe(3);
    expect(inputs[0].value).toBe('46');
    expect(inputs[1].value).toBe('55');
    expect(inputs[2].value).toBe('');

    // Edit the add-row fields.
    fireEvent.change(inputs[0], { target: { value: '46' } });
    fireEvent.change(inputs[1], { target: { value: '60' } });
    fireEvent.change(inputs[2], { target: { value: '50000' } });

    fireEvent.click(screen.getByRole('button', { name: 'Save new age band' }));

    await waitFor(() => expect(updatePremiumSlabs).toHaveBeenCalled());
    const sent = updatePremiumSlabs.mock.calls[0][0];
    expect(sent).toHaveLength(3);
    // New slab is numeric-coerced and gets next id (max(1,2)+1 = 3).
    expect(sent[2]).toEqual({ id: 3, ageFrom: 46, ageTo: 60, premium: 50000 });
  });

  it('disables the Add button while in add mode', async () => {
    fetchPremiumSlabs.mockResolvedValue(SLABS);

    renderSection();

    await screen.findByText('18–30 yrs');
    fireEvent.click(screen.getByRole('button', { name: /Add age band/ }));

    expect(screen.getByRole('button', { name: /Add age band/ })).toBeDisabled();
  });

  it('cancels the add row and closes add mode', async () => {
    fetchPremiumSlabs.mockResolvedValue(SLABS);

    renderSection();

    await screen.findByText('18–30 yrs');
    fireEvent.click(screen.getByRole('button', { name: /Add age band/ }));

    // Add row is open (save-new button present).
    expect(screen.getByRole('button', { name: 'Save new age band' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel new age band' }));

    expect(screen.queryByRole('button', { name: 'Save new age band' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add age band/ })).not.toBeDisabled();
    expect(updatePremiumSlabs).not.toHaveBeenCalled();
  });

  it('prefills add row from an empty slab list (getNextId/defaultNewSlab edge)', async () => {
    fetchPremiumSlabs.mockResolvedValue([]);
    updatePremiumSlabs.mockResolvedValue([]);

    renderSection();

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Add age band/ })).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: /Add age band/ }));

    const inputs = screen.getAllByRole('spinbutton');
    // With no existing slabs, maxAgeTo = 0 -> ageFrom 1, ageTo 10.
    expect(inputs[0].value).toBe('1');
    expect(inputs[1].value).toBe('10');

    fireEvent.change(inputs[2], { target: { value: '5000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save new age band' }));

    await waitFor(() => expect(updatePremiumSlabs).toHaveBeenCalled());
    const sent = updatePremiumSlabs.mock.calls[0][0];
    // Next id from empty list is 1.
    expect(sent[0]).toEqual({ id: 1, ageFrom: 1, ageTo: 10, premium: 5000 });
  });

  it('disables the Add button while a mutation is pending', async () => {
    fetchPremiumSlabs.mockResolvedValue(SLABS);
    let resolveUpdate;
    updatePremiumSlabs.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveUpdate = resolve;
        })
    );

    renderSection();

    await screen.findByText('18–30 yrs');
    // Kick off a delete to start a pending mutation.
    fireEvent.click(screen.getByRole('button', { name: 'Delete age band 18–30' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Add age band/ })).toBeDisabled()
    );

    resolveUpdate(SLABS);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Add age band/ })).not.toBeDisabled()
    );
  });

  it('keeps actions cell with edit/delete buttons for each slab row', async () => {
    fetchPremiumSlabs.mockResolvedValue(SLABS);

    renderSection();

    await screen.findByText('18–30 yrs');
    // Two rows -> two edit + two delete buttons.
    expect(screen.getByRole('button', { name: 'Edit age band 18–30' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit age band 31–45' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete age band 31–45' })).toBeInTheDocument();
    // Header has a visually hidden Actions label.
    expect(screen.getByText('Actions')).toBeInTheDocument();
  });
});
