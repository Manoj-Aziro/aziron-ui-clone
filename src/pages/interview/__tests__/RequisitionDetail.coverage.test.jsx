import { render, screen, waitFor } from '@testing-library/react';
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

const REQ_ID = 'req-1';
const GET_URL = `/api/v1/ta/requisitions/${REQ_ID}`;
const UPLOAD_URL = `/api/v1/ta/requisitions/${REQ_ID}/jd-upload`;
const EXTRACT_URL = `/api/v1/ta/requisitions/${REQ_ID}/extract`;

const fullRequisition = {
  id: REQ_ID,
  title: 'Senior Platform Engineer',
  department: 'Platform',
  location: 'Remote',
  status: 'open',
  work_mode: 'remote',
  seniority: 'senior',
  source: 'manual',
  required_skills: ['Go', 'Kubernetes'],
  preferred_skills: ['Rust'],
  responsibilities: ['Own services'],
  must_have_criteria: ['5y exp'],
  jd_text: 'This is the job description body.',
  jd_file_name: 'jd.pdf',
  description: 'fallback description',
  structured_jd: { level: 'senior', skills: ['Go'] },
};

function renderDetail() {
  return render(
    <MemoryRouter initialEntries={[`/interview/requisitions/${REQ_ID}`]}>
      <Routes>
        <Route path="/interview/requisitions/:id" element={<RequisitionDetail />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('RequisitionDetail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.get.mockResolvedValue({ data: fullRequisition });
    mocks.post.mockResolvedValue({ data: {} });
  });

  it('shows the loading skeleton before data resolves', () => {
    let resolveGet;
    mocks.get.mockReturnValue(new Promise((resolve) => {
      resolveGet = resolve;
    }));
    const { container } = renderDetail();
    expect(screen.queryByText('Senior Platform Engineer')).not.toBeInTheDocument();
    expect(container.querySelector('section')).toBeInTheDocument();
    resolveGet({ data: fullRequisition });
  });

  it('renders the full requisition detail once loaded', async () => {
    renderDetail();

    expect(await screen.findByText('Senior Platform Engineer')).toBeInTheDocument();
    expect(mocks.get).toHaveBeenCalledWith(GET_URL);

    expect(screen.getByText('Platform · Remote')).toBeInTheDocument();

    expect(screen.getByText('open')).toBeInTheDocument();
    expect(screen.getByText('remote')).toBeInTheDocument();
    expect(screen.getByText('senior')).toBeInTheDocument();
    expect(screen.getByText('manual')).toBeInTheDocument();

    expect(screen.getByText('Go')).toBeInTheDocument();
    expect(screen.getByText('Kubernetes')).toBeInTheDocument();
    expect(screen.getByText('Rust')).toBeInTheDocument();
    expect(screen.getByText('Own services')).toBeInTheDocument();
    expect(screen.getByText('5y exp')).toBeInTheDocument();

    expect(screen.getByText('This is the job description body.')).toBeInTheDocument();
    expect(screen.getByText('jd.pdf')).toBeInTheDocument();

    expect(screen.getByRole('button', { name: /Upload JD/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Extract/i })).toBeInTheDocument();
  });

  it('falls back to default title/subtitle/description when fields are missing', async () => {
    mocks.get.mockResolvedValue({
      data: {
        id: REQ_ID,
        description: 'description used as jd text',
        structured_jd: null,
      },
    });
    renderDetail();

    expect(await screen.findByText('Requisition')).toBeInTheDocument();
    expect(screen.getByText('No department · No location')).toBeInTheDocument();
    expect(screen.getByText('description used as jd text')).toBeInTheDocument();
  });

  it('renders the not-found empty state and toasts when load fails', async () => {
    mocks.get.mockRejectedValue({ response: { data: { message: 'boom load' } } });
    renderDetail();

    expect(await screen.findByText('Requisition not found')).toBeInTheDocument();
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('boom load'));
  });

  it('uses the fallback message when load error has no structured detail', async () => {
    mocks.get.mockRejectedValue(new Error(''));
    renderDetail();

    expect(await screen.findByText('Requisition not found')).toBeInTheDocument();
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to load requisition')
    );
  });

  it('uploads a JD file, toasts success, and reloads', async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findByText('Senior Platform Engineer');
    mocks.get.mockClear();

    const fileInput = document.querySelector('input[type="file"]');
    expect(fileInput).toBeTruthy();
    const file = new File(['jd content'], 'jd.pdf', { type: 'application/pdf' });

    await user.upload(fileInput, file);

    await waitFor(() => expect(mocks.post).toHaveBeenCalled());
    const [url, formData, config] = mocks.post.mock.calls[0];
    expect(url).toBe(UPLOAD_URL);
    expect(formData).toBeInstanceOf(FormData);
    expect(formData.get('file')).toBeInstanceOf(File);
    expect(config).toEqual({ headers: { 'Content-Type': 'multipart/form-data' } });

    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith('JD uploaded and extracted')
    );
    await waitFor(() => expect(mocks.get).toHaveBeenCalledWith(GET_URL));
  });

  it('toasts an error when JD upload fails', async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findByText('Senior Platform Engineer');

    mocks.post.mockRejectedValueOnce({ response: { data: { error: 'upload broke' } } });

    const fileInput = document.querySelector('input[type="file"]');
    const file = new File(['x'], 'broken.pdf', { type: 'application/pdf' });
    await user.upload(fileInput, file);

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('upload broke'));
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
  });

  it('does nothing when the file picker is cancelled (no file selected)', async () => {
    renderDetail();
    await screen.findByText('Senior Platform Engineer');
    mocks.post.mockClear();

    const fileInput = document.querySelector('input[type="file"]');
    Object.defineProperty(fileInput, 'files', { value: [], configurable: true });
    fileInput.dispatchEvent(new Event('change', { bubbles: true }));

    await waitFor(() => {});
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('triggers extraction, toasts success, and reloads', async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findByText('Senior Platform Engineer');
    mocks.get.mockClear();

    await user.click(screen.getByRole('button', { name: /Extract/i }));

    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith(EXTRACT_URL));
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith('JD extraction refreshed')
    );
    await waitFor(() => expect(mocks.get).toHaveBeenCalledWith(GET_URL));
  });

  it('toasts an error when extraction fails', async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findByText('Senior Platform Engineer');

    mocks.post.mockRejectedValueOnce(new Error('extract failed'));

    await user.click(screen.getByRole('button', { name: /Extract/i }));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('extract failed'));
  });

  it('opens the hidden file input when the Upload JD button is clicked', async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findByText('Senior Platform Engineer');

    const fileInput = document.querySelector('input[type="file"]');
    const clickSpy = vi.spyOn(fileInput, 'click');

    await user.click(screen.getByRole('button', { name: /Upload JD/i }));

    expect(clickSpy).toHaveBeenCalled();
  });
});
