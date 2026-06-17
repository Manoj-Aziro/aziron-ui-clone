import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import CandidateDetail from '../CandidateDetail';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  downloadCandidateCV: vi.fn(),
  hasMNHCV: vi.fn(),
}));

vi.mock('@/lib/interviewApiClient', () => ({
  default: {
    get: (...args) => mocks.get(...args),
    post: (...args) => mocks.post(...args),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args) => mocks.toastError(...args),
    success: (...args) => mocks.toastSuccess(...args),
  },
}));

vi.mock('../cvDownload', () => ({
  downloadCandidateCV: (...args) => mocks.downloadCandidateCV(...args),
  hasMNHCV: (...args) => mocks.hasMNHCV(...args),
}));

const candidate = {
  id: 'cand-1',
  name: 'Asha Rao',
  email: 'asha@example.com',
  phone: '123',
  location: 'NYC',
  status: 'active',
  skills: ['Go'],
  certifications: ['AWS'],
  education: ['BS'],
  experience_claims: ['Built X'],
  cv_text: 'cv body',
  structured_cv: { years: 5 },
  external_source: 'mynexthire',
  resume_url: 'http://x/cv',
};

function mockLoad({ claimsOk = true, mnh = false } = {}) {
  mocks.hasMNHCV.mockReturnValue(mnh);
  mocks.get.mockImplementation((url) => {
    if (url === '/api/v1/ta/candidates/cand-1') return Promise.resolve({ data: candidate });
    if (url === '/api/v1/ta/candidates/cand-1/claims') {
      return claimsOk
        ? Promise.resolve({ data: { claims: ['Claim A', 'Claim B'] } })
        : Promise.reject(new Error('no claims'));
    }
    return Promise.reject(new Error(`unexpected GET ${url}`));
  });
}

function renderDetail() {
  return render(
    <MemoryRouter initialEntries={['/interview/candidates/cand-1']}>
      <Routes>
        <Route path="/interview/candidates/:id" element={<CandidateDetail />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('CandidateDetail', () => {
  beforeEach(() => {
    mocks.get.mockReset();
    mocks.post.mockReset();
    mocks.toastError.mockReset();
    mocks.toastSuccess.mockReset();
    mocks.downloadCandidateCV.mockReset();
    mocks.hasMNHCV.mockReset();
    mockLoad();
  });

  it('renders candidate details, info grid, pill lists and claims', async () => {
    renderDetail();
    expect(await screen.findByText('Asha Rao')).toBeInTheDocument();
    expect(screen.getAllByText('asha@example.com').length).toBeGreaterThan(0);
    expect(screen.getByText('Go')).toBeInTheDocument();
    expect(screen.getByText('Claim A')).toBeInTheDocument();
  });

  it('shows not-found when candidate load fails', async () => {
    mocks.get.mockRejectedValue(new Error('boom'));
    renderDetail();
    expect(await screen.findByText('Candidate not found')).toBeInTheDocument();
    expect(mocks.toastError).toHaveBeenCalledWith('boom');
  });

  it('falls back to experience_claims when claims request fails', async () => {
    mockLoad({ claimsOk: false });
    renderDetail();
    expect(await screen.findByText('Asha Rao')).toBeInTheDocument();
    expect(screen.getByText('Built X')).toBeInTheDocument();
  });

  it('runs extract action', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: {} });
    renderDetail();
    await screen.findByText('Asha Rao');
    await user.click(screen.getByRole('button', { name: /extract/i }));
    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/ta/candidates/cand-1/extract');
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('CV extraction refreshed');
  });

  it('handles extract failure', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue(new Error('extract failed'));
    renderDetail();
    await screen.findByText('Asha Rao');
    await user.click(screen.getByRole('button', { name: /extract/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('extract failed');
    });
  });

  it('uploads a CV file via the hidden input', async () => {
    mocks.post.mockResolvedValue({ data: {} });
    const { container } = renderDetail();
    await screen.findByText('Asha Rao');
    const input = container.querySelector('input[type="file"]');
    const file = new File(['x'], 'cv.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(
        '/api/v1/ta/candidates/cand-1/cv-upload',
        expect.any(FormData),
        expect.objectContaining({ headers: { 'Content-Type': 'multipart/form-data' } })
      );
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('CV uploaded and extracted');
  });

  it('ignores upload when no file selected', async () => {
    const { container } = renderDetail();
    await screen.findByText('Asha Rao');
    mocks.post.mockClear();
    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [] } });
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('handles upload failure', async () => {
    mocks.post.mockRejectedValue(new Error('upload failed'));
    const { container } = renderDetail();
    await screen.findByText('Asha Rao');
    const input = container.querySelector('input[type="file"]');
    const file = new File(['x'], 'cv.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('upload failed');
    });
  });

  it('shows MNH download button and downloads CV', async () => {
    const user = userEvent.setup();
    mockLoad({ mnh: true });
    mocks.downloadCandidateCV.mockResolvedValue();
    renderDetail();
    await screen.findByText('Asha Rao');
    await user.click(screen.getByRole('button', { name: /download cv/i }));
    await waitFor(() => {
      expect(mocks.downloadCandidateCV).toHaveBeenCalled();
    });
  });

  it('handles download CV failure', async () => {
    const user = userEvent.setup();
    mockLoad({ mnh: true });
    mocks.downloadCandidateCV.mockRejectedValue(new Error('dl failed'));
    renderDetail();
    await screen.findByText('Asha Rao');
    await user.click(screen.getByRole('button', { name: /download cv/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('dl failed');
    });
  });
});
