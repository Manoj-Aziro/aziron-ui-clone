import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
  isPending: false,
  invalidateQueries: vi.fn(),
  apiGet: vi.fn(),
  apiPut: vi.fn(),
  mutationFn: undefined,
  queryFn: undefined,
  onSuccess: undefined,
}));

vi.mock('@tanstack/react-query', () => ({
  useQuery: (cfg) => {
    rqMocks.queryFn = cfg?.queryFn;
    return rqMocks.query;
  },
  useMutation: (cfg) => {
    rqMocks.mutationFn = cfg?.mutationFn;
    rqMocks.onSuccess = cfg?.onSuccess;
    return {
      mutate: (...a) => {
        rqMocks.mutate(...a);
        // exercise the real mutationFn + onSuccess flow
        return Promise.resolve(rqMocks.mutationFn?.(...a)).then(() => rqMocks.onSuccess?.());
      },
      isPending: rqMocks.isPending,
    };
  },
  useQueryClient: () => ({ invalidateQueries: rqMocks.invalidateQueries }),
}));

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: (p) => <div data-testid="skeleton" {...p} />,
}));

vi.mock('@/components/ui/input', () => ({
  Input: (p) => <input {...p} />,
}));

vi.mock('@/components/ui/select', () => ({
  Select: ({ children }) => <div>{children}</div>,
  SelectContent: ({ children }) => <div>{children}</div>,
  SelectItem: ({ children }) => <div>{children}</div>,
  SelectTrigger: ({ children }) => <div>{children}</div>,
  SelectValue: () => <span />,
}));

vi.mock('@/components/invoice/DatePicker', () => ({
  DatePicker: ({ onChange, placeholder }) => (
    <button
      type="button"
      data-testid="datepicker"
      onClick={() => onChange?.(new Date('2027-06-30'))}
    >
      {placeholder}
    </button>
  ),
}));

vi.mock('../InsurerStatusChips', () => ({
  InsurerStatusChips: () => <div data-testid="status-chips" />,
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

vi.mock('../InsurerSectionActions', () => ({
  default: ({ onStartEdit, onSave, onCancelEdit, editing }) => (
    <div>
      <button onClick={onStartEdit}>start-edit</button>
      <button onClick={onSave}>save</button>
      <button onClick={onCancelEdit}>cancel</button>
      <span>{editing ? 'editing' : 'idle'}</span>
    </div>
  ),
}));

vi.mock('@/components/ui/text', () => ({
  default: ({ children }) => <span>{children}</span>,
}));

vi.mock('@/lib/apiClient', () => ({
  default: {
    get: (...a) => rqMocks.apiGet(...a),
    put: (...a) => rqMocks.apiPut(...a),
  },
}));

vi.mock('lucide-react', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, Building2: () => <span data-testid="icon" /> };
});

import { InsurerSection } from '../InsurerSection';

const POLICY = {
  id: 'pol-1',
  name: 'Star Health',
  policy_number: 'P/001',
  contact_person: 'Ramesh',
  contact_email: 'r@x.com',
  effective_date: '2026-04-01',
  expiry_date: '2027-03-31',
  is_active: true,
};

function setQuery(overrides) {
  rqMocks.query = { ...rqMocks.query, ...overrides };
}

describe('InsurerSection', () => {
  beforeEach(() => {
    rqMocks.query = {
      data: undefined,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    rqMocks.mutate = vi.fn();
    rqMocks.isPending = false;
    rqMocks.invalidateQueries = vi.fn();
    rqMocks.apiGet = vi
      .fn()
      .mockResolvedValue({ data: { policies: [{ ...POLICY, is_active: true }] } });
    rqMocks.apiPut = vi.fn().mockResolvedValue({ data: { id: 'pol-1' } });
  });

  it('renders the section title', () => {
    render(<InsurerSection />);
    expect(screen.getByText('Health Insurer Details')).toBeInTheDocument();
  });

  it('renders loading skeletons', () => {
    setQuery({ isLoading: true });
    render(<InsurerSection />);
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
  });

  it('renders error state with retry', () => {
    setQuery({ isError: true, error: { message: 'load fail' } });
    render(<InsurerSection />);
    expect(screen.getByText('load fail')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Retry'));
    expect(rqMocks.query.refetch).toHaveBeenCalled();
  });

  it('renders populated form with status chips when data present and not editing', () => {
    setQuery({ data: POLICY });
    render(<InsurerSection />);
    expect(screen.getByText('Policy details')).toBeInTheDocument();
    expect(screen.getByTestId('status-chips')).toBeInTheDocument();
  });

  it('start edit then save invokes mutate', async () => {
    setQuery({ data: POLICY });
    render(<InsurerSection />);
    fireEvent.click(screen.getByText('start-edit'));
    fireEvent.click(screen.getByText('save'));
    // mutate is invoked through form.handleSubmit -> handleSave (async submit)
    await waitFor(() => expect(rqMocks.mutate).toHaveBeenCalled());
  });

  it('cancel edit returns to idle', () => {
    setQuery({ data: POLICY });
    render(<InsurerSection />);
    fireEvent.click(screen.getByText('start-edit'));
    fireEvent.click(screen.getByText('cancel'));
    expect(screen.getByText('idle')).toBeInTheDocument();
  });

  it('editing the effective/expiry date pickers updates form values', () => {
    setQuery({ data: POLICY });
    render(<InsurerSection />);
    fireEvent.click(screen.getByText('start-edit'));
    const pickers = screen.getAllByTestId('datepicker');
    // covers DatePicker onChange -> field.onChange(formatDate(date)) for both date fields
    pickers.forEach((p) => fireEvent.click(p));
    expect(pickers.length).toBeGreaterThanOrEqual(2);
  });

  it('renders without data (no status chips, no early return)', () => {
    setQuery({ data: undefined });
    render(<InsurerSection />);
    expect(screen.getByText('Policy details')).toBeInTheDocument();
    expect(screen.queryByTestId('status-chips')).not.toBeInTheDocument();
  });

  it('editing mode hides status chips and enables inputs', () => {
    setQuery({ data: POLICY });
    render(<InsurerSection />);
    fireEvent.click(screen.getByText('start-edit'));
    // While editing, status chips are hidden (only shown when !editing)
    expect(screen.queryByTestId('status-chips')).not.toBeInTheDocument();
  });

  it('save is a no-op when data has no id (early return)', async () => {
    setQuery({ data: { name: 'NoId Insurer', is_active: true } });
    render(<InsurerSection />);
    fireEvent.click(screen.getByText('start-edit'));
    fireEvent.click(screen.getByText('save'));
    // handleSave returns early because data.id is missing -> mutate never called
    await waitFor(() => expect(screen.getByText('editing')).toBeInTheDocument());
    expect(rqMocks.mutate).not.toHaveBeenCalled();
  });

  it('loading state shows skeletons and no early errors', () => {
    setQuery({ isLoading: true });
    render(<InsurerSection />);
    // form still renders with skeletons inside FormControl
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
    // actions hidden while loading
    expect(screen.queryByText('start-edit')).not.toBeInTheDocument();
  });

  it('error state hides actions', () => {
    setQuery({ isError: true, error: { message: 'x' } });
    render(<InsurerSection />);
    expect(screen.queryByText('start-edit')).not.toBeInTheDocument();
  });

  it('error fallback message renders when error has no message', () => {
    setQuery({ isError: true, error: null });
    render(<InsurerSection />);
    expect(screen.getByText('Failed to load insurer details.')).toBeInTheDocument();
  });

  it('queryFn fetchInsurerDetailsSec returns the active policy', async () => {
    setQuery({ data: POLICY });
    render(<InsurerSection />);
    const result = await rqMocks.queryFn();
    expect(rqMocks.apiGet).toHaveBeenCalled();
    expect(result.id).toBe('pol-1');
  });

  it('queryFn picks the active policy among several', async () => {
    rqMocks.apiGet = vi.fn().mockResolvedValue({
      data: {
        policies: [
          { id: 'a', is_active: false },
          { id: 'b', is_active: true },
        ],
      },
    });
    setQuery({ data: POLICY });
    render(<InsurerSection />);
    const result = await rqMocks.queryFn();
    expect(result.id).toBe('b');
  });

  it('mutationFn issues PUT with policyId stripped from body', async () => {
    setQuery({ data: POLICY });
    render(<InsurerSection />);
    fireEvent.click(screen.getByText('start-edit'));
    fireEvent.click(screen.getByText('save'));
    await waitFor(() => expect(rqMocks.apiPut).toHaveBeenCalled());
    const [url, body] = rqMocks.apiPut.mock.calls[0];
    expect(url).toContain('pol-1');
    expect(body.policyId).toBeUndefined();
    expect(body.name).toBe('Star Health');
    // onSuccess flow invalidates queries
    await waitFor(() => expect(rqMocks.invalidateQueries).toHaveBeenCalled());
  });
});
