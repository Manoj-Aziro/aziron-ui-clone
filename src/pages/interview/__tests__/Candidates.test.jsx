import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Candidates from '../Candidates';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  del: vi.fn(),
  navigate: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  hasMNHCV: vi.fn(),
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

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useNavigate: () => mocks.navigate,
  };
});

vi.mock('../cvDownload', () => ({
  hasMNHCV: (...args) => mocks.hasMNHCV(...args),
  downloadCandidateCV: (...args) => mocks.downloadCandidateCV(...args),
}));

const candidates = [
  {
    id: 'cand-1',
    name: 'Asha Rao',
    email: 'asha@example.com',
    phone: '+91 99999',
    skills: ['Go', 'React', 'SQL', 'Docker'],
    external_source: 'mynexthire',
    resume_url: 'https://x/cv.pdf',
  },
  {
    id: 'cand-2',
    name: 'Bilal Khan',
    email: 'bilal@example.com',
    phone: null,
    skills: 'Python',
  },
];

function mockLoad(rows = candidates) {
  mocks.get.mockImplementation((url) => {
    if (url === '/api/v1/ta/candidates') {
      return Promise.resolve({ data: { data: rows, total: rows.length, page: 1, limit: 25 } });
    }
    return Promise.reject(new Error(`unexpected GET ${url}`));
  });
}

function renderCandidates() {
  return render(
    <MemoryRouter>
      <Candidates />
    </MemoryRouter>
  );
}

describe('Candidates', () => {
  beforeEach(() => {
    mocks.get.mockReset();
    mocks.post.mockReset();
    mocks.put.mockReset();
    mocks.del.mockReset();
    mocks.navigate.mockReset();
    mocks.toastError.mockReset();
    mocks.toastSuccess.mockReset();
    mocks.downloadCandidateCV.mockReset();
    // first candidate has MNH CV, second does not
    mocks.hasMNHCV.mockImplementation((c) => c?.external_source === 'mynexthire');
    mockLoad();
  });

  it('renders candidate rows with skills and phone fallbacks', async () => {
    renderCandidates();

    expect(await screen.findByText('Asha Rao')).toBeInTheDocument();
    expect(screen.getByText('Bilal Khan')).toBeInTheDocument();
    // skills truncated with +N
    expect(screen.getByText(/Go, React, SQL \+1/)).toBeInTheDocument();
    expect(screen.getByText('Python')).toBeInTheDocument();
  });

  it('shows empty state when there are no candidates', async () => {
    mockLoad([]);
    renderCandidates();

    expect(await screen.findByText('No candidates found.')).toBeInTheDocument();
  });

  it('surfaces a load error toast', async () => {
    mocks.get.mockRejectedValue(new Error('load failed'));
    renderCandidates();

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('load failed');
    });
  });

  it('navigates to the candidate detail when a name is clicked', async () => {
    const user = userEvent.setup();
    renderCandidates();

    await screen.findByText('Asha Rao');
    await user.click(screen.getByText('Asha Rao'));

    expect(mocks.navigate).toHaveBeenCalledWith('/interview/candidates/cand-1');
  });

  it('downloads the MNH CV for a candidate that has one', async () => {
    const user = userEvent.setup();
    mocks.downloadCandidateCV.mockResolvedValue();
    renderCandidates();

    await screen.findByText('Asha Rao');
    const row = screen.getByText('Asha Rao').closest('tr');
    await user.click(within(row).getByRole('button', { name: /cv/i }));

    await waitFor(() => {
      expect(mocks.downloadCandidateCV).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'cand-1' })
      );
    });
  });

  it('shows an error toast when CV download fails', async () => {
    const user = userEvent.setup();
    mocks.downloadCandidateCV.mockRejectedValue(new Error('download failed'));
    renderCandidates();

    await screen.findByText('Asha Rao');
    const row = screen.getByText('Asha Rao').closest('tr');
    await user.click(within(row).getByRole('button', { name: /cv/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('download failed');
    });
  });

  it('creates a new candidate from the dialog', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: {} });
    renderCandidates();

    await screen.findByText('Asha Rao');
    await user.click(screen.getByRole('button', { name: /new candidate/i }));

    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByPlaceholderText('Jane Doe'), 'New Person');
    await user.type(within(dialog).getByPlaceholderText('jane@example.com'), 'new@example.com');
    await user.type(within(dialog).getByPlaceholderText(/Go, React/), 'Go, Rust');
    await user.click(within(dialog).getByRole('button', { name: /^save$/i }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(
        '/api/v1/ta/candidates',
        expect.objectContaining({
          name: 'New Person',
          email: 'new@example.com',
          skills: ['Go', 'Rust'],
        })
      );
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Candidate created');
  });

  it('edits an existing candidate', async () => {
    const user = userEvent.setup();
    mocks.put.mockResolvedValue({ data: {} });
    renderCandidates();

    await screen.findByText('Asha Rao');
    const row = screen.getByText('Asha Rao').closest('tr');
    await user.click(within(row).getByRole('button', { name: /^edit$/i }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Edit Candidate')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /^save$/i }));

    await waitFor(() => {
      expect(mocks.put).toHaveBeenCalledWith(
        '/api/v1/ta/candidates/cand-1',
        expect.objectContaining({ id: 'cand-1' })
      );
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Candidate updated');
  });

  it('deletes a candidate after confirmation', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    mocks.del.mockResolvedValue({ data: {} });
    renderCandidates();

    await screen.findByText('Asha Rao');
    const row = screen.getByText('Asha Rao').closest('tr');
    await user.click(within(row).getByRole('button', { name: /^delete$/i }));

    await waitFor(() => {
      expect(mocks.del).toHaveBeenCalledWith('/api/v1/ta/candidates/cand-1');
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Deleted');
    window.confirm.mockRestore();
  });

  it('uploads a CV for a candidate without an MNH CV', async () => {
    const user = userEvent.setup();
    // No candidate has an MNH CV, so clicking CV opens the uploader
    mocks.hasMNHCV.mockReturnValue(false);
    mocks.post.mockResolvedValue({ data: {} });
    const { container } = renderCandidates();

    await screen.findByText('Bilal Khan');
    const row = screen.getByText('Bilal Khan').closest('tr');
    await user.click(within(row).getByRole('button', { name: /cv/i }));

    const fileInput = container.querySelector('input[type="file"]');
    const file = new File(['resume'], 'cv.pdf', { type: 'application/pdf' });
    await user.upload(fileInput, file);

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(
        '/api/v1/ta/candidates/cand-2/cv-upload',
        expect.any(FormData),
        expect.objectContaining({ headers: expect.any(Object) })
      );
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('CV uploaded and parsed');
  });

  it('shows an error toast when candidate creation fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue(new Error('create failed'));
    renderCandidates();

    await screen.findByText('Asha Rao');
    await user.click(screen.getByRole('button', { name: /new candidate/i }));

    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByPlaceholderText('Jane Doe'), 'Person');
    await user.type(within(dialog).getByPlaceholderText('jane@example.com'), 'p@example.com');
    await user.click(within(dialog).getByRole('button', { name: /^save$/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('create failed');
    });
  });
});
