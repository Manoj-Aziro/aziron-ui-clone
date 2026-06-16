import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import RequisitionDetail from '../RequisitionDetail';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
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

const requisition = {
  id: 'req-1',
  title: 'Go Engineer',
  department: 'Platform',
  location: 'Remote',
  status: 'open',
  work_mode: 'remote',
  seniority: 'senior',
  source: 'manual',
  required_skills: ['Go'],
  preferred_skills: ['K8s'],
  responsibilities: ['Build'],
  must_have_criteria: ['Cloud'],
  jd_text: 'jd body',
  jd_file_name: 'jd.pdf',
  structured_jd: { level: 'L5' },
};

function mockLoad() {
  mocks.get.mockImplementation((url) => {
    if (url === '/api/v1/ta/requisitions/req-1') return Promise.resolve({ data: requisition });
    return Promise.reject(new Error(`unexpected GET ${url}`));
  });
}

function renderDetail() {
  return render(
    <MemoryRouter initialEntries={['/interview/requisitions/req-1']}>
      <Routes>
        <Route path="/interview/requisitions/:id" element={<RequisitionDetail />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('RequisitionDetail', () => {
  beforeEach(() => {
    mocks.get.mockReset();
    mocks.post.mockReset();
    mocks.toastError.mockReset();
    mocks.toastSuccess.mockReset();
    mockLoad();
  });

  it('renders requisition details, info grid and pill lists', async () => {
    renderDetail();
    expect(await screen.findByText('Go Engineer')).toBeInTheDocument();
    expect(screen.getByText('Platform · Remote')).toBeInTheDocument();
    expect(screen.getByText('Go')).toBeInTheDocument();
    expect(screen.getByText('K8s')).toBeInTheDocument();
  });

  it('shows not-found when requisition load fails', async () => {
    mocks.get.mockRejectedValue(new Error('boom'));
    renderDetail();
    expect(await screen.findByText('Requisition not found')).toBeInTheDocument();
    expect(mocks.toastError).toHaveBeenCalledWith('boom');
  });

  it('runs extract action', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: {} });
    renderDetail();
    await screen.findByText('Go Engineer');
    await user.click(screen.getByRole('button', { name: /extract/i }));
    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/ta/requisitions/req-1/extract');
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('JD extraction refreshed');
  });

  it('handles extract failure', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue(new Error('extract failed'));
    renderDetail();
    await screen.findByText('Go Engineer');
    await user.click(screen.getByRole('button', { name: /extract/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('extract failed');
    });
  });

  it('uploads a JD file via the hidden input', async () => {
    mocks.post.mockResolvedValue({ data: {} });
    const { container } = renderDetail();
    await screen.findByText('Go Engineer');
    const input = container.querySelector('input[type="file"]');
    const file = new File(['x'], 'jd.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(
        '/api/v1/ta/requisitions/req-1/jd-upload',
        expect.any(FormData),
        expect.objectContaining({ headers: { 'Content-Type': 'multipart/form-data' } })
      );
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('JD uploaded and extracted');
  });

  it('ignores upload when no file selected', async () => {
    const { container } = renderDetail();
    await screen.findByText('Go Engineer');
    mocks.post.mockClear();
    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [] } });
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('handles upload failure', async () => {
    mocks.post.mockRejectedValue(new Error('upload failed'));
    const { container } = renderDetail();
    await screen.findByText('Go Engineer');
    const input = container.querySelector('input[type="file"]');
    const file = new File(['x'], 'jd.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('upload failed');
    });
  });

  it('renders fallbacks when title/department/location missing', async () => {
    mocks.get.mockImplementation(() =>
      Promise.resolve({ data: { id: 'req-1', status: 'open' } })
    );
    renderDetail();
    expect(await screen.findByText('Requisition')).toBeInTheDocument();
    expect(screen.getByText('No department · No location')).toBeInTheDocument();
  });
});
