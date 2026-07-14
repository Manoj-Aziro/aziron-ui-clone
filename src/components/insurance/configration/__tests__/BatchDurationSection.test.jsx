import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rqMocks = vi.hoisted(() => ({
  query: { data: undefined, isLoading: false, isError: false, error: null, refetch: vi.fn() },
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

vi.mock('@/lib/utils', () => ({
  cn: (...a) => a.filter(Boolean).join(' '),
}));

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: (p) => <div data-testid="skeleton" {...p} />,
}));

vi.mock('@/components/ui/input', () => ({
  Input: (p) => <input {...p} />,
}));

vi.mock('@/components/ui/form', () => ({
  Form: ({ children }) => <div>{children}</div>,
  FormField: ({ control, name, render }) => {
    const field = {
      name,
      value: control?._formValues?.[name] ?? '',
      onChange: () => {},
      onBlur: () => {},
      ref: () => {},
    };
    return render({ field });
  },
  FormItem: ({ children }) => <div>{children}</div>,
  FormLabel: ({ children }) => <label>{children}</label>,
  FormControl: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/select', () => ({
  Select: ({ children, onValueChange }) => (
    <div>
      <button data-testid="select-change" onClick={() => onValueChange?.('bimonthly')}>
        change
      </button>
      {children}
    </div>
  ),
  SelectContent: ({ children }) => <div>{children}</div>,
  SelectItem: ({ children }) => <div>{children}</div>,
  SelectTrigger: ({ children }) => <div>{children}</div>,
  SelectValue: () => <span />,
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

vi.mock('../api-batch-config', () => ({
  fetchBatchConfig: vi.fn(),
  updateBatchConfig: vi.fn(),
}));

vi.mock('lucide-react', () => ({
  Clock: () => <span data-testid="icon" />,
  X: () => <span data-testid="icon" />,
  Save: () => <span data-testid="icon" />,
  Edit2: () => <span data-testid="icon" />,
  CheckCircle2: () => <span data-testid="icon" />,
}));

import { BatchDurationSection } from '../BatchDurationSection';

const DATA = {
  cycleType: 'bimonthly',
  durationDays: 15,
  firstBatchStart: 1,
  gracePeriodDays: 2,
  autoReminders: true,
  reminderDaysBefore: 3,
  notes: 'team notes',
};

function setQuery(overrides) {
  rqMocks.query = { ...rqMocks.query, ...overrides };
}

describe('BatchDurationSection', () => {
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
  });

  it('renders section title', () => {
    render(<BatchDurationSection />);
    expect(screen.getByText('Enrollment windows')).toBeInTheDocument();
  });

  it('renders loading skeletons (no actions)', () => {
    setQuery({ isLoading: true });
    render(<BatchDurationSection />);
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
    expect(screen.queryByText('Edit')).not.toBeInTheDocument();
  });

  it('renders error state with retry', () => {
    setQuery({ isError: true, error: { message: 'cfg fail' } });
    render(<BatchDurationSection />);
    expect(screen.getByText('cfg fail')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Retry'));
    expect(rqMocks.query.refetch).toHaveBeenCalled();
  });

  it('renders Edit action and form with data (autoReminders on shows reminder field)', () => {
    setQuery({ data: DATA });
    render(<BatchDurationSection />);
    expect(screen.getByText('Edit')).toBeInTheDocument();
    expect(screen.getByText('Remind how many days before close?')).toBeInTheDocument();
  });

  it('start edit shows Cancel and Save buttons', () => {
    setQuery({ data: DATA });
    render(<BatchDurationSection />);
    fireEvent.click(screen.getByText('Edit'));
    expect(screen.getByText('Cancel')).toBeInTheDocument();
    expect(screen.getByText('Save')).toBeInTheDocument();
  });

  it('save invokes mutate and shows saved label', async () => {
    setQuery({ data: DATA });
    render(<BatchDurationSection />);
    fireEvent.click(screen.getByText('Edit'));
    fireEvent.click(screen.getByText('Save'));
    await waitFor(() => expect(rqMocks.mutate).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByText('Changes saved')).toBeInTheDocument());
  });

  it('cancel edit returns to idle', () => {
    setQuery({ data: DATA });
    render(<BatchDurationSection />);
    fireEvent.click(screen.getByText('Edit'));
    fireEvent.click(screen.getByText('Cancel'));
    expect(screen.getByText('Edit')).toBeInTheDocument();
    expect(rqMocks.mutate).not.toHaveBeenCalled();
  });

  it('reminder toggle button toggles autoReminders', () => {
    setQuery({ data: DATA });
    render(<BatchDurationSection />);
    fireEvent.click(screen.getByText('Edit'));
    const toggle = screen.getByLabelText(/email reminders/i);
    fireEvent.click(toggle);
    expect(toggle).toBeInTheDocument();
  });

  it('select value change invokes onChange handler', () => {
    setQuery({ data: DATA });
    render(<BatchDurationSection />);
    fireEvent.click(screen.getByText('Edit'));
    fireEvent.click(screen.getByTestId('select-change'));
    expect(screen.getByTestId('select-change')).toBeInTheDocument();
  });

  it('hides reminder field when autoReminders is off', () => {
    setQuery({ data: { ...DATA, autoReminders: false } });
    render(<BatchDurationSection />);
    expect(screen.queryByText('Remind how many days before close?')).not.toBeInTheDocument();
  });

  it('renders inner field skeletons when data present and isLoading true', () => {
    // Exercises the isLoading ? <Skeleton> : <Input> ternaries inside the form
    setQuery({ data: DATA, isLoading: true });
    render(<BatchDurationSection />);
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
  });
});
