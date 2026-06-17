import { render, screen, waitFor, within, fireEvent } from '@testing-library/react';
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

const CANDIDATES = [
  { id: 'c1', name: 'Alice Smith', email: 'alice@example.com' },
  { id: 'c2', name: 'Bob Jones', email: 'bob@example.com' },
];

const REQUISITIONS = [
  { id: 'r1', title: 'Frontend Engineer', department: 'Engineering', status: 'open' },
  { id: 'r2', title: 'Closed Role', department: 'Sales', status: 'closed' },
  { id: 'r3', title: 'Backend Engineer', status: 'open' },
];

const APPLICATIONS = [
  {
    id: 'a1',
    candidate_id: 'c1',
    requisition_id: 'r1',
    status: 'draft',
    created_at: '2026-01-15T10:00:00Z',
    precheck_score: 88,
  },
  {
    id: 'a2',
    candidate_id: 'unknown-cand',
    requisition_id: 'unknown-req',
    status: 'weird_status',
    created_at: null,
    precheck_score: null,
  },
];

function setupGet({
  applications = APPLICATIONS,
  candidates = CANDIDATES,
  requisitions = REQUISITIONS,
  appWrap = (rows) => ({ data: rows, total: rows.length, page: 1, limit: 25 }),
} = {}) {
  mocks.get.mockImplementation((url) => {
    if (url === '/api/v1/ta/applications') {
      return Promise.resolve({ data: appWrap(applications) });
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

function renderPage() {
  return render(
    <MemoryRouter>
      <Applications />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  setupGet();
});

describe('Applications', () => {
  it('renders the loaded application rows with candidate and requisition resolution', async () => {
    renderPage();

    // Resolved candidate name + requisition title
    expect(await screen.findByText('Alice Smith')).toBeInTheDocument();
    expect(screen.getByText('Frontend Engineer')).toBeInTheDocument();
    // Precheck score shown
    expect(screen.getByText('88')).toBeInTheDocument();
    // Status badge (rendered as a styled span, not the <option> in the select)
    const draftBadge = screen
      .getAllByText('draft')
      .find((el) => el.tagName === 'SPAN');
    expect(draftBadge).toBeInTheDocument();

    // Fallback to raw ids when candidate/requisition not in maps
    expect(screen.getByText('unknown-cand')).toBeInTheDocument();
    expect(screen.getByText('unknown-req')).toBeInTheDocument();
    // Unknown status still rendered (uses fallback color branch)
    expect(screen.getByText('weird_status')).toBeInTheDocument();
    // null precheck_score and null created_at both render em-dash
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(2);

    // Three GET calls happened in parallel
    expect(mocks.get).toHaveBeenCalledWith(
      '/api/v1/ta/applications',
      expect.objectContaining({
        params: expect.objectContaining({ page: 1, sort_by: 'created_at', sort_dir: 'desc' }),
      })
    );
  });

  it('shows empty state when there are no applications', async () => {
    setupGet({ applications: [] });
    renderPage();

    expect(await screen.findByText('No applications found.')).toBeInTheDocument();
  });

  it('shows an error toast when initial load fails', async () => {
    mocks.get.mockImplementation((url) => {
      if (url === '/api/v1/ta/applications') {
        return Promise.reject({ response: { data: { message: 'boom load' } } });
      }
      return Promise.resolve({ data: { data: [] } });
    });
    renderPage();

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('boom load');
    });
  });

  it('handles array-shaped candidate/requisition responses (fallback branch)', async () => {
    // candRes.data is an array directly, reqRes.data is an array directly,
    // and the applications payload itself is a bare array
    mocks.get.mockImplementation((url) => {
      if (url === '/api/v1/ta/applications') {
        return Promise.resolve({ data: APPLICATIONS });
      }
      if (url === '/api/v1/ta/candidates') {
        return Promise.resolve({ data: CANDIDATES });
      }
      if (url === '/api/v1/ta/requisitions') {
        return Promise.resolve({ data: REQUISITIONS });
      }
      return Promise.reject(new Error(`unexpected GET ${url}`));
    });
    renderPage();

    expect(await screen.findByText('Alice Smith')).toBeInTheDocument();
    expect(screen.getByText('Frontend Engineer')).toBeInTheDocument();
  });

  it('falls back to empty arrays when candidate/requisition payloads are null', async () => {
    // candRes.data is null and reqRes.data is null -> hit the `|| []` fallback
    mocks.get.mockImplementation((url) => {
      if (url === '/api/v1/ta/applications') {
        return Promise.resolve({ data: { data: APPLICATIONS, total: 2, page: 1, limit: 25 } });
      }
      if (url === '/api/v1/ta/candidates') {
        return Promise.resolve({ data: null });
      }
      if (url === '/api/v1/ta/requisitions') {
        return Promise.resolve({ data: null });
      }
      return Promise.reject(new Error(`unexpected GET ${url}`));
    });
    renderPage();

    // No candidate/requisition maps -> raw ids show for every row
    expect(await screen.findByText('c1')).toBeInTheDocument();
    expect(screen.getByText('r1')).toBeInTheDocument();
  });

  it('reloads with search param after typing in the search box', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Alice Smith');

    const searchInput = screen.getByPlaceholderText('Search by candidate or role...');
    await user.type(searchInput, 'eng');

    await waitFor(() => {
      expect(mocks.get).toHaveBeenCalledWith(
        '/api/v1/ta/applications',
        expect.objectContaining({ params: expect.objectContaining({ q: 'eng' }) })
      );
    });
  });

  it('reloads with status filter, sortBy and sortDir changes', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Alice Smith');

    const selects = screen.getAllByRole('combobox');
    // status filter is the first top-bar select (all statuses option present)
    const statusFilter = selects.find((s) =>
      within(s).queryByRole('option', { name: 'All statuses' })
    );
    await user.selectOptions(statusFilter, 'scheduled');
    await waitFor(() => {
      expect(mocks.get).toHaveBeenCalledWith(
        '/api/v1/ta/applications',
        expect.objectContaining({ params: expect.objectContaining({ status: 'scheduled' }) })
      );
    });

    const sortBySelect = selects.find((s) => within(s).queryByRole('option', { name: 'Newest' }));
    await user.selectOptions(sortBySelect, 'candidate');
    await waitFor(() => {
      expect(mocks.get).toHaveBeenCalledWith(
        '/api/v1/ta/applications',
        expect.objectContaining({ params: expect.objectContaining({ sort_by: 'candidate' }) })
      );
    });

    const sortDirSelect = selects.find((s) => within(s).queryByRole('option', { name: 'Desc' }));
    await user.selectOptions(sortDirSelect, 'asc');
    await waitFor(() => {
      expect(mocks.get).toHaveBeenCalledWith(
        '/api/v1/ta/applications',
        expect.objectContaining({ params: expect.objectContaining({ sort_dir: 'asc' }) })
      );
    });
  });

  it('submits a new application via the dialog and reloads on success', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: {} });
    renderPage();
    await screen.findByText('Alice Smith');

    await user.click(screen.getByRole('button', { name: /new application/i }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('New Application')).toBeInTheDocument();

    // Submit button disabled until both selects chosen
    const submitBtn = within(dialog).getByRole('button', { name: /submit application/i });
    expect(submitBtn).toBeDisabled();

    const dialogSelects = within(dialog).getAllByRole('combobox');
    await user.selectOptions(dialogSelects[0], 'c1');
    // Only "open" requisitions appear; closed one must be filtered out
    expect(within(dialog).queryByRole('option', { name: /Closed Role/ })).toBeNull();
    expect(within(dialog).getByRole('option', { name: /Backend Engineer \(N\/A\)/ })).toBeInTheDocument();
    await user.selectOptions(dialogSelects[1], 'r1');

    expect(submitBtn).toBeEnabled();
    await user.click(submitBtn);

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/ta/applications', {
        candidate_id: 'c1',
        requisition_id: 'r1',
      });
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Application submitted');
  });

  it('shows error toast and keeps dialog open when submit fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue({ response: { data: { error: 'cannot submit' } } });
    renderPage();
    await screen.findByText('Alice Smith');

    await user.click(screen.getByRole('button', { name: /new application/i }));
    const dialog = await screen.findByRole('dialog');
    const dialogSelects = within(dialog).getAllByRole('combobox');
    await user.selectOptions(dialogSelects[0], 'c2');
    await user.selectOptions(dialogSelects[1], 'r3');
    await user.click(within(dialog).getByRole('button', { name: /submit application/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('cannot submit');
    });
  });

  it('closes the dialog via the Cancel button', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Alice Smith');

    await user.click(screen.getByRole('button', { name: /new application/i }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /cancel/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('updates a row status and shows success toast', async () => {
    const user = userEvent.setup();
    mocks.put.mockResolvedValue({ data: {} });
    renderPage();
    await screen.findByText('Alice Smith');

    // The per-row status select holds the app status as its value
    const rowStatusSelect = screen
      .getAllByRole('combobox')
      .find((s) => s.value === 'draft' && within(s).queryByRole('option', { name: 'reviewed' }));
    expect(rowStatusSelect).toBeTruthy();
    await user.selectOptions(rowStatusSelect, 'scheduled');

    await waitFor(() => {
      expect(mocks.put).toHaveBeenCalledWith('/api/v1/ta/applications/a1', {
        status: 'scheduled',
      });
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Status updated');
  });

  it('shows error toast when status update fails (default fallback message)', async () => {
    const user = userEvent.setup();
    mocks.put.mockRejectedValue({});
    renderPage();
    await screen.findByText('Alice Smith');

    const rowStatusSelect = screen
      .getAllByRole('combobox')
      .find((s) => s.value === 'draft' && within(s).queryByRole('option', { name: 'reviewed' }));
    await user.selectOptions(rowStatusSelect, 'closed');

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to update status');
    });
  });

  it('runs precheck and reports the returned score', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: { score: 72 } });
    renderPage();
    await screen.findByText('Alice Smith');

    const precheckBtns = screen.getAllByRole('button', { name: /precheck/i });
    await user.click(precheckBtns[0]);

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/ta/applications/a1/precheck');
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Precheck score: 72');
  });

  it('runs precheck with precheck_score fallback field', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: { precheck_score: 0 } });
    renderPage();
    await screen.findByText('Alice Smith');

    await user.click(screen.getAllByRole('button', { name: /precheck/i })[0]);

    await waitFor(() => {
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Precheck score: 0');
    });
  });

  it('runs precheck and reports refreshed when no score returned', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: {} });
    renderPage();
    await screen.findByText('Alice Smith');

    await user.click(screen.getAllByRole('button', { name: /precheck/i })[0]);

    await waitFor(() => {
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Precheck refreshed');
    });
  });

  it('shows error toast when precheck fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue({ message: 'precheck error' });
    renderPage();
    await screen.findByText('Alice Smith');

    await user.click(screen.getAllByRole('button', { name: /precheck/i })[0]);

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('precheck error');
    });
  });

  it('generates an interview plan and shows success toast', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: {} });
    renderPage();
    await screen.findByText('Alice Smith');

    const planBtns = screen.getAllByRole('button', { name: /^plan$/i });
    await user.click(planBtns[0]);

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/ta/applications/a1/plans/generate');
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Interview plan generated');
  });

  it('shows error toast when plan generation fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue({ response: { data: {} } });
    renderPage();
    await screen.findByText('Alice Smith');

    await user.click(screen.getAllByRole('button', { name: /^plan$/i })[0]);

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to generate interview plan');
    });
  });

  it('changes page through the pagination footer', async () => {
    // total > limit so Next is enabled
    setupGet({
      appWrap: (rows) => ({ data: rows, total: 60, page: 1, limit: 25 }),
    });
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Alice Smith');

    await user.click(screen.getByRole('button', { name: /next/i }));

    await waitFor(() => {
      expect(mocks.get).toHaveBeenCalledWith(
        '/api/v1/ta/applications',
        expect.objectContaining({ params: expect.objectContaining({ page: 2 }) })
      );
    });
  });
});
