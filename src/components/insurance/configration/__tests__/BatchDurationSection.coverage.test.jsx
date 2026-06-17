import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BatchDurationSection } from '../BatchDurationSection';
import { fetchBatchConfig, updateBatchConfig } from '../api-batch-config';

vi.mock('../api-batch-config', () => ({
  fetchBatchConfig: vi.fn(),
  updateBatchConfig: vi.fn(),
}));

// Tiny stubs for lucide icons so we can assert presence by testid.
vi.mock('lucide-react', () => ({
  Clock: (props) => <svg data-testid="icon-clock" {...props} />,
  X: (props) => <svg data-testid="icon-x" {...props} />,
  Save: (props) => <svg data-testid="icon-save" {...props} />,
  Edit2: (props) => <svg data-testid="icon-edit" {...props} />,
  CheckCircle2: (props) => <svg data-testid="icon-check" {...props} />,
  ChevronDown: (props) => <svg data-testid="icon-chevron" {...props} />,
}));

const BASE_CONFIG = {
  cycleType: 'bimonthly',
  durationDays: 15,
  firstBatchStart: 1,
  gracePeriodDays: 2,
  autoReminders: true,
  reminderDaysBefore: 3,
  notes: 'Some internal note',
};

function createClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
}

function renderSection() {
  const client = createClient();
  const utils = render(
    <QueryClientProvider client={client}>
      <BatchDurationSection />
    </QueryClientProvider>
  );
  return { ...utils, client };
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('BatchDurationSection', () => {
  it('shows the loading skeletons while the query is pending', () => {
    // Never-resolving promise keeps the query in loading state.
    fetchBatchConfig.mockReturnValue(new Promise(() => {}));
    renderSection();

    // Header/title is always rendered.
    expect(screen.getByText('Enrollment windows')).toBeInTheDocument();
    // No Edit action while loading.
    expect(screen.queryByText('Edit')).not.toBeInTheDocument();
    // The form (data branch) is not rendered.
    expect(screen.queryByText('Enrollment frequency *')).not.toBeInTheDocument();
  });

  it('renders the form with config values once data has loaded', async () => {
    fetchBatchConfig.mockResolvedValue(BASE_CONFIG);
    renderSection();

    await waitFor(() => {
      expect(screen.getByText('Enrollment frequency *')).toBeInTheDocument();
    });

    // Edit action appears when not loading and not error.
    expect(screen.getByText('Edit')).toBeInTheDocument();
    // Window length input reflects loaded value.
    const durationInput = screen.getByPlaceholderText('15');
    expect(durationInput).toHaveValue(15);
    // autoReminders true -> reminder field is visible.
    expect(screen.getByText('Remind how many days before close?')).toBeInTheDocument();
    // Inputs are disabled (not editing).
    expect(durationInput).toBeDisabled();
  });

  it('renders an error message and retries on click', async () => {
    fetchBatchConfig.mockRejectedValueOnce(new Error('boom network'));
    renderSection();

    await waitFor(() => {
      expect(screen.getByText('boom network')).toBeInTheDocument();
    });
    // No Edit action in error state.
    expect(screen.queryByText('Edit')).not.toBeInTheDocument();

    // Second call succeeds when retry is pressed.
    fetchBatchConfig.mockResolvedValueOnce(BASE_CONFIG);
    fireEvent.click(screen.getByText('Retry'));

    await waitFor(() => {
      expect(screen.getByText('Enrollment frequency *')).toBeInTheDocument();
    });
    expect(fetchBatchConfig).toHaveBeenCalledTimes(2);
  });

  it('renders the default error message when error has no message', async () => {
    // Reject with an object lacking a message property.
    fetchBatchConfig.mockRejectedValue({});
    renderSection();

    await waitFor(() => {
      expect(
        screen.getByText('Failed to load batch configuration.')
      ).toBeInTheDocument();
    });
  });

  it('enters edit mode and enables inputs', async () => {
    fetchBatchConfig.mockResolvedValue(BASE_CONFIG);
    renderSection();

    await waitFor(() => expect(screen.getByText('Edit')).toBeInTheDocument());

    fireEvent.click(screen.getByText('Edit'));

    // Save + Cancel buttons appear in edit mode.
    expect(screen.getByText('Save')).toBeInTheDocument();
    expect(screen.getByText('Cancel')).toBeInTheDocument();

    // Inputs become enabled.
    expect(screen.getByPlaceholderText('15')).not.toBeDisabled();
  });

  it('cancels edit mode and restores values', async () => {
    fetchBatchConfig.mockResolvedValue(BASE_CONFIG);
    renderSection();

    await waitFor(() => expect(screen.getByText('Edit')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Edit'));

    const durationInput = screen.getByPlaceholderText('15');
    fireEvent.change(durationInput, { target: { value: '99' } });
    expect(durationInput).toHaveValue(99);

    fireEvent.click(screen.getByText('Cancel'));

    // Back to view mode -> Edit button shown again, value reset.
    await waitFor(() => expect(screen.getByText('Edit')).toBeInTheDocument());
    expect(screen.getByPlaceholderText('15')).toHaveValue(15);
  });

  it('toggles the email reminders switch and hides reminder field when off', async () => {
    fetchBatchConfig.mockResolvedValue(BASE_CONFIG);
    renderSection();

    await waitFor(() => expect(screen.getByText('Edit')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Edit'));

    // Initially on (autoReminders true) -> aria-label is "Turn off..."
    const toggle = screen.getByLabelText('Turn off email reminders');
    expect(
      screen.getByText('Remind how many days before close?')
    ).toBeInTheDocument();

    fireEvent.click(toggle);

    // Now off -> reminder field gone and aria-label flips.
    await waitFor(() =>
      expect(
        screen.queryByText('Remind how many days before close?')
      ).not.toBeInTheDocument()
    );
    expect(screen.getByLabelText('Turn on email reminders')).toBeInTheDocument();
  });

  it('saves changes, shows the saved indicator, then hides it after the timeout', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fetchBatchConfig.mockResolvedValue(BASE_CONFIG);
    updateBatchConfig.mockResolvedValue(BASE_CONFIG);

    const { client } = renderSection();
    const invalidateSpy = vi.spyOn(client, 'invalidateQueries');

    await waitFor(() => expect(screen.getByText('Edit')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Edit'));

    fireEvent.click(screen.getByText('Save'));

    await waitFor(() => expect(updateBatchConfig).toHaveBeenCalledTimes(1));
    // onSuccess invalidates the query.
    expect(invalidateSpy).toHaveBeenCalled();

    // After success we leave edit mode and show "Changes saved".
    await waitFor(() => expect(screen.getByText('Edit')).toBeInTheDocument());
    expect(screen.getByText('Changes saved')).toBeInTheDocument();

    // Advance past the 2500ms timeout -> saved indicator disappears.
    await vi.advanceTimersByTimeAsync(2600);
    await waitFor(() =>
      expect(screen.queryByText('Changes saved')).not.toBeInTheDocument()
    );
  });

  it('submits the form via native submit (onSubmit handler)', async () => {
    fetchBatchConfig.mockResolvedValue(BASE_CONFIG);
    updateBatchConfig.mockResolvedValue(BASE_CONFIG);
    renderSection();

    await waitFor(() => expect(screen.getByText('Edit')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Edit'));

    const notes = screen.getByPlaceholderText(
      'Notes for your team (not shown to employees)'
    );
    // Submit the form element directly to exercise the form onSubmit path.
    fireEvent.submit(notes.closest('form'));

    await waitFor(() => expect(updateBatchConfig).toHaveBeenCalledTimes(1));
  });

  it('renders when autoReminders is falsy without the reminder field', async () => {
    fetchBatchConfig.mockResolvedValue({ ...BASE_CONFIG, autoReminders: false });
    renderSection();

    await waitFor(() => expect(screen.getByText('Edit')).toBeInTheDocument());
    expect(
      screen.queryByText('Remind how many days before close?')
    ).not.toBeInTheDocument();
    // Toggle should report "Turn on" since reminders are off.
    expect(screen.getByLabelText('Turn on email reminders')).toBeInTheDocument();
  });
});
