import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rqMocks = vi.hoisted(() => ({
  query: { data: undefined, isLoading: false, isError: false, refetch: vi.fn() },
  mutate: vi.fn(),
  isPending: false,
  invalidateQueries: vi.fn(),
}));

vi.mock('@tanstack/react-query', () => ({
  useQuery: () => rqMocks.query,
  useMutation: ({ onSuccess }) => ({
    mutate: (...a) => {
      rqMocks.mutate(...a);
      onSuccess?.();
    },
    isPending: rqMocks.isPending,
  }),
  useQueryClient: () => ({ invalidateQueries: rqMocks.invalidateQueries }),
}));

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: (p) => <div data-testid="skeleton" {...p} />,
}));

vi.mock('@/components/ui/input', () => ({
  Input: (p) => <input {...p} />,
}));

vi.mock('../api-default-coverage', () => ({
  fetchDefaultCoverage: vi.fn(),
  updateDefaultCoverage: vi.fn(),
}));

vi.mock('lucide-react', () => ({
  ShieldCheck: () => <span data-testid="icon" />,
  X: () => <span data-testid="icon" />,
  Save: () => <span data-testid="icon" />,
  Edit2: () => <span data-testid="icon" />,
  CheckCircle2: (p) => <span data-testid="icon" {...p} />,
  Loader2: () => <span data-testid="icon" />,
}));

import { DefaultCoverageSection } from '../DefaultCoverageSection';

const DATA = { sumInsured: 200000 };

function setQuery(overrides) {
  rqMocks.query = { ...rqMocks.query, ...overrides };
}

describe('DefaultCoverageSection', () => {
  beforeEach(() => {
    rqMocks.query = { data: undefined, isLoading: false, isError: false, refetch: vi.fn() };
    rqMocks.mutate = vi.fn();
    rqMocks.isPending = false;
    rqMocks.invalidateQueries = vi.fn();
  });

  it('renders the title', () => {
    render(<DefaultCoverageSection />);
    expect(screen.getByText(/Default coverage for missed enrollments/)).toBeInTheDocument();
  });

  it('renders loading skeleton', () => {
    setQuery({ isLoading: true });
    render(<DefaultCoverageSection />);
    expect(screen.getByTestId('skeleton')).toBeInTheDocument();
  });

  it('renders error state and retry calls refetch', () => {
    setQuery({ isError: true });
    render(<DefaultCoverageSection />);
    expect(screen.getByText('Failed to load')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Retry'));
    expect(rqMocks.query.refetch).toHaveBeenCalled();
  });

  it('renders input + edit button when data present', () => {
    setQuery({ data: DATA });
    render(<DefaultCoverageSection />);
    expect(screen.getByLabelText('Edit default coverage')).toBeInTheDocument();
  });

  it('start edit then save invokes mutate and shows saved icon', async () => {
    setQuery({ data: DATA });
    render(<DefaultCoverageSection />);
    fireEvent.click(screen.getByLabelText('Edit default coverage'));
    fireEvent.click(screen.getByLabelText('Save'));
    await waitFor(() => expect(rqMocks.mutate).toHaveBeenCalled());
    // onSuccess sets saved + back to non-editing
    await waitFor(() =>
      expect(screen.getByLabelText('Edit default coverage')).toBeInTheDocument()
    );
    expect(screen.getByLabelText('Saved')).toBeInTheDocument();
  });

  it('cancel edit returns to non-editing without mutate', () => {
    setQuery({ data: DATA });
    render(<DefaultCoverageSection />);
    fireEvent.click(screen.getByLabelText('Edit default coverage'));
    fireEvent.click(screen.getByLabelText('Cancel'));
    expect(screen.getByLabelText('Edit default coverage')).toBeInTheDocument();
    expect(rqMocks.mutate).not.toHaveBeenCalled();
  });

  it('shows spinner when mutation is pending in editing mode', () => {
    setQuery({ data: DATA });
    rqMocks.isPending = true;
    render(<DefaultCoverageSection />);
    fireEvent.click(screen.getByLabelText('Edit default coverage'));
    // Save button disabled when pending
    expect(screen.getByLabelText('Save')).toBeDisabled();
  });
});
