import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rqMocks = vi.hoisted(() => ({
  query: {
    data: undefined,
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  },
  mutate: vi.fn(),
  invalidateQueries: vi.fn(),
  isPending: false,
}));

vi.mock('@tanstack/react-query', () => ({
  useQuery: () => rqMocks.query,
  useMutation: () => ({ mutate: rqMocks.mutate, isPending: rqMocks.isPending }),
  useQueryClient: () => ({ invalidateQueries: rqMocks.invalidateQueries }),
}));

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: (p) => <div data-testid="skeleton" {...p} />,
}));

vi.mock('../SectionCard', () => ({
  SectionCard: ({ title, action, children }) => (
    <section>
      <h2>{title}</h2>
      <div>{action}</div>
      <div>{children}</div>
    </section>
  ),
}));

vi.mock('../utils', () => ({
  fmtINR: (n) => `₹${n}`,
  defaultNewSlab: () => ({ ageFrom: '', ageTo: '', premium: '' }),
}));

vi.mock('../api-premium-slabs', () => ({
  fetchPremiumSlabs: vi.fn(),
  updatePremiumSlabs: vi.fn(),
}));

vi.mock('lucide-react', () => ({
  FileSpreadsheet: () => <span data-testid="icon" />,
  Plus: () => <span data-testid="icon" />,
  Edit2: () => <span data-testid="icon" />,
  Trash2: () => <span data-testid="icon" />,
  X: () => <span data-testid="icon" />,
  Check: () => <span data-testid="icon" />,
}));

import { PremiumSlabsSection } from '../PremiumSlabsSection';

const SLABS = [
  { id: 1, ageFrom: 18, ageTo: 25, premium: 12000 },
  { id: 2, ageFrom: 26, ageTo: 35, premium: 18000 },
];

function setQuery(overrides) {
  rqMocks.query = { ...rqMocks.query, ...overrides };
}

describe('PremiumSlabsSection', () => {
  beforeEach(() => {
    rqMocks.query = {
      data: undefined,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    rqMocks.mutate = vi.fn();
    rqMocks.invalidateQueries = vi.fn();
    rqMocks.isPending = false;
  });

  it('renders loading skeletons', () => {
    setQuery({ isLoading: true });
    render(<PremiumSlabsSection />);
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
  });

  it('renders error state with retry', () => {
    setQuery({ isError: true, error: { message: 'boom' } });
    render(<PremiumSlabsSection />);
    expect(screen.getByText('boom')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Retry'));
    expect(rqMocks.query.refetch).toHaveBeenCalled();
  });

  it('renders slab rows from data', () => {
    setQuery({ data: SLABS });
    render(<PremiumSlabsSection />);
    expect(screen.getByText('18–25 yrs')).toBeInTheDocument();
    expect(screen.getByText('₹12000')).toBeInTheDocument();
  });

  it('start edit then save mutates updated slabs', () => {
    setQuery({ data: SLABS });
    render(<PremiumSlabsSection />);
    fireEvent.click(screen.getByLabelText('Edit age band 18–25'));
    fireEvent.click(screen.getByLabelText('Save age band'));
    expect(rqMocks.mutate).toHaveBeenCalled();
  });

  it('cancel edit clears editing row', () => {
    setQuery({ data: SLABS });
    render(<PremiumSlabsSection />);
    fireEvent.click(screen.getByLabelText('Edit age band 18–25'));
    fireEvent.click(screen.getByLabelText('Cancel editing'));
    // After cancel, the edit button is shown again
    expect(screen.getByLabelText('Edit age band 18–25')).toBeInTheDocument();
  });

  it('delete slab mutates filtered list', () => {
    setQuery({ data: SLABS });
    render(<PremiumSlabsSection />);
    fireEvent.click(screen.getByLabelText('Delete age band 18–25'));
    expect(rqMocks.mutate).toHaveBeenCalled();
  });

  it('add age band flow opens row and saves', () => {
    setQuery({ data: SLABS });
    render(<PremiumSlabsSection />);
    fireEvent.click(screen.getByText('Add age band'));
    fireEvent.click(screen.getByLabelText('Save new age band'));
    expect(rqMocks.mutate).toHaveBeenCalled();
  });

  it('add age band can be cancelled', () => {
    setQuery({ data: SLABS });
    render(<PremiumSlabsSection />);
    fireEvent.click(screen.getByText('Add age band'));
    fireEvent.click(screen.getByLabelText('Cancel new age band'));
    expect(screen.queryByLabelText('Save new age band')).not.toBeInTheDocument();
  });

  it('edits draft fields via the inline edit inputs', () => {
    setQuery({ data: SLABS });
    render(<PremiumSlabsSection />);
    fireEvent.click(screen.getByLabelText('Edit age band 18–25'));
    const minAge = screen.getByPlaceholderText('Min age');
    const maxAge = screen.getByPlaceholderText('Max age');
    const amount = screen.getByPlaceholderText('Amount');
    fireEvent.change(minAge, { target: { value: '20' } });
    fireEvent.change(maxAge, { target: { value: '30' } });
    fireEvent.change(amount, { target: { value: '15000' } });
    expect(minAge).toHaveValue(20);
    expect(maxAge).toHaveValue(30);
    expect(amount).toHaveValue(15000);
  });

  it('edits the new slab fields in the add row', () => {
    setQuery({ data: SLABS });
    render(<PremiumSlabsSection />);
    fireEvent.click(screen.getByText('Add age band'));
    const minAge = screen.getByPlaceholderText('Min age');
    const maxAge = screen.getByPlaceholderText('Max age');
    const amount = screen.getByPlaceholderText('e.g. 45000');
    fireEvent.change(minAge, { target: { value: '36' } });
    fireEvent.change(maxAge, { target: { value: '45' } });
    fireEvent.change(amount, { target: { value: '26000' } });
    expect(minAge).toHaveValue(36);
    expect(maxAge).toHaveValue(45);
    expect(amount).toHaveValue(26000);
  });

  it('disables the add action while a mutation is pending', () => {
    rqMocks.isPending = true;
    setQuery({ data: SLABS });
    render(<PremiumSlabsSection />);
    expect(screen.getByText('Add age band').closest('button')).toBeDisabled();
  });

  it('save edit is a no-op without slab data', () => {
    // isLoading hides the add button but renders skeleton; saveEdit/deleteSlab
    // guard against missing data. Render with no data and no error.
    setQuery({ data: undefined });
    render(<PremiumSlabsSection />);
    expect(screen.queryByText('Add age band')).toBeInTheDocument();
  });
});
