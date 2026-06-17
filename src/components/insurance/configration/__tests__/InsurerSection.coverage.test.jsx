import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi, beforeEach } from 'vitest';

// --- Mocks ---------------------------------------------------------------

vi.mock('lucide-react', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    Building2: () => <span data-testid="building-icon" />,
    X: () => <span data-testid="x-icon" />,
    Save: () => <span data-testid="save-icon" />,
    Edit2: () => <span data-testid="edit-icon" />,
    CheckCircle2: () => <span data-testid="check-icon" />,
    Loader2: () => <span data-testid="loader-icon" />,
    AlertCircle: () => <span data-testid="alert-icon" />,
  };
});

// Mock the DatePicker so we can drive its onChange directly and avoid the
// heavy popover/calendar tree.
vi.mock('@/components/invoice/DatePicker', () => ({
  DatePicker: ({ value, onChange, placeholder, disabled }) => (
    <button
      type="button"
      data-testid={`datepicker-${placeholder}`}
      data-disabled={disabled === true ? 'true' : 'false'}
      data-value={value ? value.toISOString() : ''}
      onClick={() => onChange(new Date('2027-03-15T00:00:00Z'))}
    >
      {placeholder}
    </button>
  ),
}));

const mockGet = vi.fn();
const mockPut = vi.fn();

vi.mock('@/lib/apiClient', () => ({
  default: {
    get: (...args) => mockGet(...args),
    put: (...args) => mockPut(...args),
  },
}));

// Import after mocks are registered.
import { InsurerSection } from '../InsurerSection';
import { CONFIG_ENDPOINTS } from '../../common/api-contsants';

const { ACTIVE_POLICY } = CONFIG_ENDPOINTS;

const ACTIVE_POLICY_DATA = {
  id: 'policy-123',
  name: 'Star Health Insurance',
  policy_number: 'P/161123/01/2026',
  contact_person: 'Ramesh Subramaniam',
  contact_email: 'rm@insurer.com',
  contact_phone: '+91 99999 99999',
  effective_date: '2026-01-01T00:00:00Z',
  expiry_date: '2027-01-01T00:00:00Z',
  is_active: true,
};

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
  const utils = render(
    <QueryClientProvider client={client}>
      <InsurerSection />
    </QueryClientProvider>
  );
  return { ...utils, client };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
});

describe('InsurerSection — loading state', () => {
  it('renders the section header and skeletons while loading', () => {
    // Never-resolving promise keeps query in loading state.
    mockGet.mockReturnValue(new Promise(() => {}));
    renderSection();

    expect(screen.getByText('Health Insurer Details')).toBeInTheDocument();
    expect(
      screen.getByText('Provide details of your health insurance provider and policy')
    ).toBeInTheDocument();
    // Form labels are present even while loading.
    expect(screen.getByText(/Insurer Name/i)).toBeInTheDocument();
    expect(screen.getByText('Policy Number *')).toBeInTheDocument();
    // While loading, actions are hidden -> no Edit button.
    expect(screen.queryByRole('button', { name: /edit/i })).not.toBeInTheDocument();
  });
});

describe('InsurerSection — success state', () => {
  it('loads active policy, populates fields and shows Edit action + status chips', async () => {
    mockGet.mockResolvedValue({
      data: {
        policies: [
          { ...ACTIVE_POLICY_DATA, id: 'inactive-1', is_active: false },
          ACTIVE_POLICY_DATA,
        ],
      },
    });

    renderSection();

    // Edit button appears once data is loaded (showActions true).
    expect(await screen.findByRole('button', { name: /edit/i })).toBeInTheDocument();

    // apiClient.get called with the ACTIVE_POLICY endpoint.
    expect(mockGet).toHaveBeenCalledWith(ACTIVE_POLICY);

    // Field gets the active policy value via form.reset.
    await waitFor(() => {
      expect(screen.getByDisplayValue('Star Health Insurance')).toBeInTheDocument();
    });
    expect(screen.getByDisplayValue('P/161123/01/2026')).toBeInTheDocument();

    // Inputs are disabled (view mode).
    const nameInput = screen.getByDisplayValue('Star Health Insurance');
    expect(nameInput).toBeDisabled();

    // Status chips render when data present and not editing.
    expect(screen.getByText(/Coverage active/i)).toBeInTheDocument();

    // DatePickers are disabled in view mode.
    const effectivePicker = screen.getByTestId('datepicker-Select effective date');
    expect(effectivePicker).toHaveAttribute('data-disabled', 'true');
  });
});

describe('InsurerSection — edit / cancel flow', () => {
  it('enters edit mode, enables fields, hides chips, then cancels back to view', async () => {
    mockGet.mockResolvedValue({
      data: { policies: [ACTIVE_POLICY_DATA] },
    });

    renderSection();

    const editBtn = await screen.findByRole('button', { name: /edit/i });

    // Status chips visible before editing.
    expect(screen.getByText(/Coverage active/i)).toBeInTheDocument();

    fireEvent.click(editBtn);

    // Now in edit mode: Save + Cancel buttons present.
    expect(await screen.findByRole('button', { name: /save/i })).toBeInTheDocument();
    const cancelBtn = screen.getByRole('button', { name: /cancel/i });

    // Fields are now enabled.
    await waitFor(() => {
      expect(screen.getByDisplayValue('Star Health Insurance')).toBeEnabled();
    });

    // Chips hidden during edit.
    expect(screen.queryByText(/Coverage active/i)).not.toBeInTheDocument();

    // DatePicker now enabled (disabled prop is a function, not true).
    const effectivePicker = screen.getByTestId('datepicker-Select effective date');
    expect(effectivePicker).toHaveAttribute('data-disabled', 'false');

    // Cancel -> back to view mode with Edit button.
    fireEvent.click(cancelBtn);
    expect(await screen.findByRole('button', { name: /edit/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /save/i })).not.toBeInTheDocument();
  });
});

describe('InsurerSection — save flow', () => {
  it('saves edited values via apiClient.put and shows "Changes saved"', async () => {
    mockGet.mockResolvedValue({
      data: { policies: [ACTIVE_POLICY_DATA] },
    });
    mockPut.mockResolvedValue({ data: { ...ACTIVE_POLICY_DATA, name: 'Updated Co' } });

    renderSection();

    const editBtn = await screen.findByRole('button', { name: /edit/i });
    fireEvent.click(editBtn);

    const nameInput = await screen.findByDisplayValue('Star Health Insurance');
    fireEvent.change(nameInput, { target: { value: 'Updated Co' } });

    const saveBtn = screen.getByRole('button', { name: /save/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(mockPut).toHaveBeenCalledTimes(1);
    });

    // PUT called against ACTIVE_POLICY/<id> with the trimmed payload (no policyId).
    const [url, body] = mockPut.mock.calls[0];
    expect(url).toBe(`${ACTIVE_POLICY}/policy-123`);
    expect(body).toMatchObject({
      name: 'Updated Co',
      policy_number: 'P/161123/01/2026',
      contact_person: 'Ramesh Subramaniam',
      contact_email: 'rm@insurer.com',
      is_active: true,
    });
    expect(body).not.toHaveProperty('policyId');
    // expiry_date normalized to YYYY-MM-DD.
    expect(body.expiry_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    // onSuccess -> back to view mode + saved indicator.
    expect(await screen.findByText('Changes saved')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /edit/i })).toBeInTheDocument();
  });

  it('clears the "Changes saved" indicator after the timeout', async () => {
    vi.useFakeTimers();
    mockGet.mockResolvedValue({ data: { policies: [ACTIVE_POLICY_DATA] } });
    mockPut.mockResolvedValue({ data: ACTIVE_POLICY_DATA });

    const client = makeClient();
    render(
      <QueryClientProvider client={client}>
        <InsurerSection />
      </QueryClientProvider>
    );

    // Drive the query/mutation while fake timers are active.
    const editBtn = await vi.waitFor(() =>
      screen.getByRole('button', { name: /edit/i })
    );
    fireEvent.click(editBtn);

    const saveBtn = await vi.waitFor(() => screen.getByRole('button', { name: /save/i }));
    fireEvent.click(saveBtn);

    await vi.waitFor(() => expect(mockPut).toHaveBeenCalled());
    await vi.waitFor(() => expect(screen.getByText('Changes saved')).toBeInTheDocument());

    // Advance past the 2500ms timeout -> indicator removed.
    vi.advanceTimersByTime(2600);
    await vi.waitFor(() =>
      expect(screen.queryByText('Changes saved')).not.toBeInTheDocument()
    );
    vi.useRealTimers();
  });

  it('does not call put when active policy has no id (guard branch)', async () => {
    const noId = { ...ACTIVE_POLICY_DATA, id: undefined };
    mockGet.mockResolvedValue({ data: { policies: [noId] } });

    renderSection();

    const editBtn = await screen.findByRole('button', { name: /edit/i });
    fireEvent.click(editBtn);

    const saveBtn = await screen.findByRole('button', { name: /save/i });
    fireEvent.click(saveBtn);

    // handleSave returns early -> put never invoked.
    await new Promise((r) => setTimeout(r, 50));
    expect(mockPut).not.toHaveBeenCalled();
  });
});

describe('InsurerSection — error state', () => {
  it('shows an error message and a Retry button that refetches', async () => {
    mockGet.mockRejectedValueOnce(new Error('Network down'));

    renderSection();

    // Error message rendered (custom error.message).
    expect(await screen.findByText('Network down')).toBeInTheDocument();

    // Actions hidden during error (no Edit button).
    expect(screen.queryByRole('button', { name: /edit/i })).not.toBeInTheDocument();

    // Retry triggers another fetch (this time succeeds).
    mockGet.mockResolvedValueOnce({ data: { policies: [ACTIVE_POLICY_DATA] } });
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));

    expect(await screen.findByRole('button', { name: /edit/i })).toBeInTheDocument();
    expect(mockGet).toHaveBeenCalledTimes(2);
  });

  it('falls back to the default error message when error has no message', async () => {
    // Reject with an error whose message is empty -> default text used.
    mockGet.mockRejectedValue({ message: '' });

    renderSection();

    expect(
      await screen.findByText('Failed to load insurer details.')
    ).toBeInTheDocument();
  });
});

describe('InsurerSection — date picker interaction', () => {
  it('updates the effective date field when the date picker changes', async () => {
    mockGet.mockResolvedValue({ data: { policies: [ACTIVE_POLICY_DATA] } });
    mockPut.mockResolvedValue({ data: ACTIVE_POLICY_DATA });

    renderSection();

    const editBtn = await screen.findByRole('button', { name: /edit/i });
    fireEvent.click(editBtn);

    const effectivePicker = await screen.findByTestId('datepicker-Select effective date');
    // Triggers field.onChange(formatDate(date)) -> covers parseDate/formatDate paths.
    fireEvent.click(effectivePicker);

    const expiryPicker = screen.getByTestId('datepicker-Select expiry date');
    fireEvent.click(expiryPicker);

    // Save to confirm normalized expiry date flows through handleSave.
    fireEvent.click(screen.getByRole('button', { name: /save/i }));
    await waitFor(() => expect(mockPut).toHaveBeenCalled());
    const [, body] = mockPut.mock.calls[0];
    expect(body.expiry_date).toBe('2027-03-15');
  });
});
