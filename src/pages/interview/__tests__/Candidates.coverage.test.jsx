import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

import Candidates from '../Candidates';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  del: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  navigate: vi.fn(),
  downloadCandidateCV: vi.fn(),
}));

vi.mock('@/lib/interviewApiClient', () => ({
  default: {
    get: (...args) => mocks.get(...args),
    post: (...args) => mocks.post(...args),
    put: (...args) => mocks.put(...args),
    delete: (...args) => mocks.del(...args),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args) => mocks.toastError(...args),
    success: (...args) => mocks.toastSuccess(...args),
  },
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mocks.navigate,
  };
});

// Keep real hasMNHCV logic, only stub the actual download side-effect.
vi.mock('../cvDownload', async () => {
  const actual = await vi.importActual('../cvDownload');
  return {
    ...actual,
    downloadCandidateCV: (...args) => mocks.downloadCandidateCV(...args),
  };
});

const baseCandidates = [
  {
    id: 'c1',
    name: 'Jane Doe',
    email: 'jane@example.com',
    phone: '+91 99999',
    skills: ['Go', 'React', 'SQL', 'Rust', 'Python'],
    external_source: 'mynexthire',
    resume_url: 'https://mnh/resume.pdf',
  },
  {
    id: 'c2',
    name: 'John Roe',
    email: 'john@example.com',
    phone: '',
    skills: 'soloskill',
    external_source: 'manual',
  },
  {
    id: 'c3',
    name: 'No Skills',
    email: 'nos@example.com',
    skills: [],
  },
];

function listResponse(rows = baseCandidates, extra = {}) {
  return {
    data: { data: rows, total: rows.length, page: 1, limit: 25, ...extra },
  };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <Candidates />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.get.mockResolvedValue(listResponse());
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Candidates page', () => {
  it('loads and renders candidates with skills truncation and phone fallback', async () => {
    renderPage();

    expect(await screen.findByText('Jane Doe')).toBeInTheDocument();
    expect(screen.getByText('John Roe')).toBeInTheDocument();
    expect(screen.getByText('No Skills')).toBeInTheDocument();

    // initial load uses default sort params
    expect(mocks.get).toHaveBeenCalledWith(
      '/api/v1/ta/candidates',
      expect.objectContaining({
        params: expect.objectContaining({ sort_by: 'created_at', sort_dir: 'desc', page: 1 }),
      })
    );

    // array skills slice(0,3) + overflow count
    expect(screen.getByText(/Go, React, SQL/)).toBeInTheDocument();
    expect(screen.getByText(/\+2/)).toBeInTheDocument();
    // string skills shown directly
    expect(screen.getByText('soloskill')).toBeInTheDocument();
    // empty array skills -> em dash
    const noSkillsRow = screen.getByText('No Skills').closest('tr');
    expect(within(noSkillsRow).getByText('—')).toBeInTheDocument();
    // empty phone -> em dash
    const johnRow = screen.getByText('John Roe').closest('tr');
    expect(within(johnRow).getByText('—')).toBeInTheDocument();
  });

  it('shows empty state when no candidates returned', async () => {
    mocks.get.mockResolvedValue(listResponse([], { total: 0 }));
    renderPage();
    expect(await screen.findByText('No candidates found.')).toBeInTheDocument();
  });

  it('shows error toast when load fails', async () => {
    mocks.get.mockRejectedValue({ response: { data: { message: 'boom' } } });
    renderPage();
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('boom'));
  });

  it('navigates to candidate detail when clicking name', async () => {
    renderPage();
    const name = await screen.findByText('Jane Doe');
    fireEvent.click(name);
    expect(mocks.navigate).toHaveBeenCalledWith('/interview/candidates/c1');
  });

  it('searches with debounced page reset and passes q param', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Jane Doe');

    const searchInput = screen.getByPlaceholderText('Search by name or email...');
    await user.type(searchInput, 'jane');

    await waitFor(() =>
      expect(mocks.get).toHaveBeenLastCalledWith(
        '/api/v1/ta/candidates',
        expect.objectContaining({ params: expect.objectContaining({ q: 'jane', page: 1 }) })
      )
    );
  });

  it('changes sort field and direction', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Jane Doe');

    const selects = screen.getAllByRole('combobox');
    // first select = sortBy, second = sortDir
    await user.selectOptions(selects[0], 'name');
    await waitFor(() =>
      expect(mocks.get).toHaveBeenLastCalledWith(
        '/api/v1/ta/candidates',
        expect.objectContaining({ params: expect.objectContaining({ sort_by: 'name' }) })
      )
    );

    await user.selectOptions(selects[1], 'asc');
    await waitFor(() =>
      expect(mocks.get).toHaveBeenLastCalledWith(
        '/api/v1/ta/candidates',
        expect.objectContaining({ params: expect.objectContaining({ sort_dir: 'asc' }) })
      )
    );
  });

  it('creates a new candidate via dialog with skills parsing', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: {} });
    renderPage();
    await screen.findByText('Jane Doe');

    await user.click(screen.getByRole('button', { name: /new candidate/i }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('New Candidate')).toBeInTheDocument();
    await user.type(within(dialog).getByPlaceholderText('Jane Doe'), 'New Person');
    await user.type(within(dialog).getByPlaceholderText('jane@example.com'), 'new@p.com');
    await user.type(
      within(dialog).getByPlaceholderText('Go, React, PostgreSQL'),
      'A, , B , C'
    );

    await user.click(within(dialog).getByRole('button', { name: /^save$/i }));

    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith(
        '/api/v1/ta/candidates',
        expect.objectContaining({
          name: 'New Person',
          email: 'new@p.com',
          skills: ['A', 'B', 'C'],
        })
      )
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Candidate created');
  });

  it('disables save until required fields filled, and cancel closes dialog', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Jane Doe');

    await user.click(screen.getByRole('button', { name: /new candidate/i }));
    const dialog = await screen.findByRole('dialog');

    const saveBtn = within(dialog).getByRole('button', { name: /^save$/i });
    expect(saveBtn).toBeDisabled();

    await user.click(within(dialog).getByRole('button', { name: /cancel/i }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    );
  });

  it('edits an existing candidate, joining array skills into form and sending PUT', async () => {
    const user = userEvent.setup();
    mocks.put.mockResolvedValue({ data: {} });
    renderPage();
    await screen.findByText('Jane Doe');

    const janeRow = screen.getByText('Jane Doe').closest('tr');
    await user.click(within(janeRow).getByRole('button', { name: /edit/i }));

    expect(await screen.findByText('Edit Candidate')).toBeInTheDocument();
    const dialog = screen.getByRole('dialog');
    // array skills joined with ', '
    expect(within(dialog).getByDisplayValue('Go, React, SQL, Rust, Python')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: /^save$/i }));
    await waitFor(() =>
      expect(mocks.put).toHaveBeenCalledWith(
        '/api/v1/ta/candidates/c1',
        expect.objectContaining({ id: 'c1', skills: ['Go', 'React', 'SQL', 'Rust', 'Python'] })
      )
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Candidate updated');
  });

  it('edit form handles string-skills candidate', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('John Roe');

    const johnRow = screen.getByText('John Roe').closest('tr');
    await user.click(within(johnRow).getByRole('button', { name: /edit/i }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByDisplayValue('soloskill')).toBeInTheDocument();
  });

  it('saving with empty skills yields empty array', async () => {
    const user = userEvent.setup();
    mocks.put.mockResolvedValue({ data: {} });
    renderPage();
    await screen.findByText('No Skills');

    const row = screen.getByText('No Skills').closest('tr');
    await user.click(within(row).getByRole('button', { name: /edit/i }));
    const dialog = await screen.findByRole('dialog');
    // skills field empty for empty-array candidate
    await user.click(within(dialog).getByRole('button', { name: /^save$/i }));
    await waitFor(() =>
      expect(mocks.put).toHaveBeenCalledWith(
        '/api/v1/ta/candidates/c3',
        expect.objectContaining({ skills: [] })
      )
    );
  });

  it('shows error toast when save fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue({ response: { data: { error: 'save-bad' } } });
    renderPage();
    await screen.findByText('Jane Doe');

    await user.click(screen.getByRole('button', { name: /new candidate/i }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByPlaceholderText('Jane Doe'), 'X');
    await user.type(within(dialog).getByPlaceholderText('jane@example.com'), 'x@x.com');
    await user.click(within(dialog).getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('save-bad'));
  });

  it('deletes a candidate after confirm', async () => {
    const user = userEvent.setup();
    mocks.del.mockResolvedValue({ data: {} });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderPage();
    await screen.findByText('Jane Doe');

    const janeRow = screen.getByText('Jane Doe').closest('tr');
    await user.click(within(janeRow).getByRole('button', { name: /delete/i }));

    await waitFor(() =>
      expect(mocks.del).toHaveBeenCalledWith('/api/v1/ta/candidates/c1')
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Deleted');
  });

  it('does not delete when confirm cancelled', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderPage();
    await screen.findByText('Jane Doe');

    const janeRow = screen.getByText('Jane Doe').closest('tr');
    await user.click(within(janeRow).getByRole('button', { name: /delete/i }));
    expect(mocks.del).not.toHaveBeenCalled();
  });

  it('shows error toast when delete fails', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    mocks.del.mockRejectedValue(new Error('del-fail'));
    renderPage();
    await screen.findByText('Jane Doe');

    const janeRow = screen.getByText('Jane Doe').closest('tr');
    await user.click(within(janeRow).getByRole('button', { name: /delete/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('del-fail'));
  });

  it('downloads CV for MyNextHire candidate (has CV)', async () => {
    const user = userEvent.setup();
    mocks.downloadCandidateCV.mockResolvedValue(undefined);
    renderPage();
    await screen.findByText('Jane Doe');

    const janeRow = screen.getByText('Jane Doe').closest('tr');
    await user.click(within(janeRow).getByRole('button', { name: /cv/i }));

    await waitFor(() =>
      expect(mocks.downloadCandidateCV).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'c1' })
      )
    );
  });

  it('shows error toast when CV download fails', async () => {
    const user = userEvent.setup();
    mocks.downloadCandidateCV.mockRejectedValue({ response: { data: { message: 'dl-fail' } } });
    renderPage();
    await screen.findByText('Jane Doe');

    const janeRow = screen.getByText('Jane Doe').closest('tr');
    await user.click(within(janeRow).getByRole('button', { name: /cv/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('dl-fail'));
  });

  it('uploads CV for candidate without MyNextHire CV via hidden file input', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: {} });
    const { container } = renderPage();
    await screen.findByText('John Roe');

    // John Roe is manual -> hasMNHCV false -> CV button triggers file chooser
    const johnRow = screen.getByText('John Roe').closest('tr');
    await user.click(within(johnRow).getByRole('button', { name: /cv/i }));

    const fileInput = container.querySelector('input[type="file"]');
    expect(fileInput).toBeTruthy();
    const file = new File(['hello'], 'cv.pdf', { type: 'application/pdf' });
    await user.upload(fileInput, file);

    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith(
        '/api/v1/ta/candidates/c2/cv-upload',
        expect.any(FormData),
        expect.objectContaining({
          headers: { 'Content-Type': 'multipart/form-data' },
        })
      )
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith('CV uploaded and parsed');
  });

  it('shows error toast when CV upload fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue(new Error('up-fail'));
    const { container } = renderPage();
    await screen.findByText('John Roe');

    const johnRow = screen.getByText('John Roe').closest('tr');
    await user.click(within(johnRow).getByRole('button', { name: /cv/i }));

    const fileInput = container.querySelector('input[type="file"]');
    const file = new File(['hello'], 'cv.pdf', { type: 'application/pdf' });
    await user.upload(fileInput, file);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('up-fail'));
  });

  it('CV upload no-ops when no file selected', async () => {
    const user = userEvent.setup();
    const { container } = renderPage();
    await screen.findByText('John Roe');

    const johnRow = screen.getByText('John Roe').closest('tr');
    await user.click(within(johnRow).getByRole('button', { name: /cv/i }));

    const fileInput = container.querySelector('input[type="file"]');
    // fire change with no files
    fireEvent.change(fileInput, { target: { files: [] } });
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('paginates via footer Next button', async () => {
    const user = userEvent.setup();
    // 60 total -> 3 pages, Next enabled
    mocks.get.mockResolvedValue(listResponse(baseCandidates, { total: 60, page: 1, limit: 25 }));
    renderPage();
    await screen.findByText('Jane Doe');

    await user.click(screen.getByRole('button', { name: /next/i }));
    await waitFor(() =>
      expect(mocks.get).toHaveBeenLastCalledWith(
        '/api/v1/ta/candidates',
        expect.objectContaining({ params: expect.objectContaining({ page: 2 }) })
      )
    );
  });
});
