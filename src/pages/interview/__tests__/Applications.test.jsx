import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Applications from '../Applications';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('@/lib/interviewApiClient', () => ({
  default: {
    get: (...args) => mocks.get(...args),
    post: (...args) => mocks.post(...args),
    put: (...args) => mocks.put(...args),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args) => mocks.toastError(...args),
    success: (...args) => mocks.toastSuccess(...args),
  },
}));

const applications = [
  {
    id: 'app-1',
    candidate_id: 'cand-1',
    requisition_id: 'req-1',
    status: 'ready_for_interview',
    created_at: '2026-06-01T10:00:00Z',
    precheck_score: 88,
  },
  {
    id: 'app-2',
    candidate_id: 'cand-missing',
    requisition_id: 'req-missing',
    status: 'draft',
    created_at: null,
    precheck_score: null,
  },
];

const candidates = [
  { id: 'cand-1', name: 'Asha Rao', email: 'asha@example.com' },
];

const requisitions = [
  { id: 'req-1', title: 'Go Engineer', department: 'Platform', status: 'open' },
  { id: 'req-2', title: 'Closed Role', status: 'closed' },
];

function mockLoad(apps = applications) {
  mocks.get.mockImplementation((url) => {
    if (url === '/api/v1/ta/applications') {
      return Promise.resolve({ data: { data: apps, total: apps.length, page: 1, limit: 25 } });
    }
    if (url === '/api/v1/ta/candidates') {
      return Promise.resolve({ data: { data: candidates } });
    }
    if (url === '/api/v1/ta/requisitions') {
      return Promise.resolve({ data: { data: requisitions } });
    }
    return Promise.reject(new Error(`unexpected GET ${url}`));
  });
}

function renderApplications() {
  return render(
    <MemoryRouter>
      <Applications />
    </MemoryRouter>
  );
}

describe('Applications', () => {
  beforeEach(() => {
    mocks.get.mockReset();
    mocks.post.mockReset();
    mocks.put.mockReset();
    mocks.toastError.mockReset();
    mocks.toastSuccess.mockReset();
    mockLoad();
  });

  it('renders application rows with resolved candidate/requisition names', async () => {
    renderApplications();

    expect(await screen.findByText('Asha Rao')).toBeInTheDocument();
    expect(screen.getByText('Go Engineer')).toBeInTheDocument();
    // Fallback to ids when maps miss
    expect(screen.getByText('cand-missing')).toBeInTheDocument();
    expect(screen.getByText('req-missing')).toBeInTheDocument();
  });

  it('shows empty state when there are no applications', async () => {
    mockLoad([]);
    renderApplications();

    expect(await screen.findByText('No applications found.')).toBeInTheDocument();
  });

  it('surfaces a load error toast', async () => {
    mocks.get.mockRejectedValue(new Error('load failed'));
    renderApplications();

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('load failed');
    });
  });

  it('runs precheck for a row and refreshes', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: { score: 72 } });
    renderApplications();

    await screen.findByText('Asha Rao');
    const prechecks = screen.getAllByRole('button', { name: /precheck/i });
    await user.click(prechecks[0]);

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/ta/applications/app-1/precheck');
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Precheck score: 72');
  });

  it('generates a plan for a row', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: {} });
    renderApplications();

    await screen.findByText('Asha Rao');
    const plans = screen.getAllByRole('button', { name: /^plan$/i });
    await user.click(plans[0]);

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/ta/applications/app-1/plans/generate');
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Interview plan generated');
  });

  it('updates the status of an application via the row select', async () => {
    const user = userEvent.setup();
    mocks.put.mockResolvedValue({ data: {} });
    renderApplications();

    await screen.findByText('Asha Rao');
    const row = screen.getByText('Asha Rao').closest('tr');
    const statusSelect = within(row).getByRole('combobox');
    await user.selectOptions(statusSelect, 'closed');

    await waitFor(() => {
      expect(mocks.put).toHaveBeenCalledWith('/api/v1/ta/applications/app-1', { status: 'closed' });
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Status updated');
  });

  it('submits a new application from the dialog', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: {} });
    renderApplications();

    await screen.findByText('Asha Rao');
    await user.click(screen.getByRole('button', { name: /new application/i }));

    const dialog = await screen.findByRole('dialog');
    const selects = within(dialog).getAllByRole('combobox');
    await user.selectOptions(selects[0], 'cand-1');
    await user.selectOptions(selects[1], 'req-1');
    await user.click(within(dialog).getByRole('button', { name: /submit application/i }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/ta/applications', {
        candidate_id: 'cand-1',
        requisition_id: 'req-1',
      });
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Application submitted');
  });

  it('filters by search and status without throwing', async () => {
    const user = userEvent.setup();
    renderApplications();

    await screen.findByText('Asha Rao');
    await user.type(screen.getByPlaceholderText(/search by candidate/i), 'asha');
    const statusFilter = screen.getAllByRole('combobox')[0];
    await user.selectOptions(statusFilter, 'draft');

    await waitFor(() => {
      expect(mocks.get).toHaveBeenCalled();
    });
  });

  it('changes both sort selects which re-triggers the load', async () => {
    const user = userEvent.setup();
    renderApplications();

    await screen.findByText('Asha Rao');
    mocks.get.mockClear();
    mockLoad();
    await user.selectOptions(screen.getByDisplayValue('Newest'), 'candidate');
    await user.selectOptions(screen.getByDisplayValue('Desc'), 'asc');

    await waitFor(() => {
      expect(mocks.get).toHaveBeenCalled();
    });
  });

  it('shows "Precheck refreshed" when the precheck returns no score', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: {} });
    renderApplications();

    await screen.findByText('Asha Rao');
    const prechecks = screen.getAllByRole('button', { name: /precheck/i });
    await user.click(prechecks[0]);

    await waitFor(() => {
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Precheck refreshed');
    });
  });

  it('surfaces an error toast when precheck fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue(new Error('precheck boom'));
    renderApplications();

    await screen.findByText('Asha Rao');
    const prechecks = screen.getAllByRole('button', { name: /precheck/i });
    await user.click(prechecks[0]);

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('precheck boom');
    });
  });

  it('surfaces an error toast when generating a plan fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue(new Error('plan boom'));
    renderApplications();

    await screen.findByText('Asha Rao');
    const plans = screen.getAllByRole('button', { name: /^plan$/i });
    await user.click(plans[0]);

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('plan boom');
    });
  });

  it('surfaces an error toast when updating a status fails', async () => {
    const user = userEvent.setup();
    mocks.put.mockRejectedValue(new Error('status boom'));
    renderApplications();

    await screen.findByText('Asha Rao');
    const row = screen.getByText('Asha Rao').closest('tr');
    const statusSelect = within(row).getByRole('combobox');
    await user.selectOptions(statusSelect, 'closed');

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('status boom');
    });
  });

  it('surfaces an error toast when submitting a new application fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue(new Error('submit boom'));
    renderApplications();

    await screen.findByText('Asha Rao');
    await user.click(screen.getByRole('button', { name: /new application/i }));

    const dialog = await screen.findByRole('dialog');
    const selects = within(dialog).getAllByRole('combobox');
    await user.selectOptions(selects[0], 'cand-1');
    await user.selectOptions(selects[1], 'req-1');
    await user.click(within(dialog).getByRole('button', { name: /submit application/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('submit boom');
    });
  });

  it('closes the new-application dialog via cancel', async () => {
    const user = userEvent.setup();
    renderApplications();

    await screen.findByText('Asha Rao');
    await user.click(screen.getByRole('button', { name: /new application/i }));

    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /cancel/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('falls back to bare arrays when candidate/requisition responses are unwrapped', async () => {
    mocks.get.mockImplementation((url) => {
      if (url === '/api/v1/ta/applications') {
        return Promise.resolve({
          data: { data: applications, total: applications.length, page: 1, limit: 25 },
        });
      }
      if (url === '/api/v1/ta/candidates') {
        return Promise.resolve({ data: candidates });
      }
      if (url === '/api/v1/ta/requisitions') {
        return Promise.resolve({ data: requisitions });
      }
      return Promise.reject(new Error(`unexpected GET ${url}`));
    });
    renderApplications();

    expect(await screen.findByText('Asha Rao')).toBeInTheDocument();
  });
});
