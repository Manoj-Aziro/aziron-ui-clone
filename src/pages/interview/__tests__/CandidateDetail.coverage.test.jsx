import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import CandidateDetail from '../CandidateDetail';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

// interviewApiClient is the default export used both directly by CandidateDetail
// and indirectly by cvDownload.js (the real module is exercised for coverage).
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

const CAND_ID = 'cand-7';

const baseCandidate = {
  id: CAND_ID,
  name: 'Asha Rao',
  email: 'asha@example.com',
  phone: '555-1234',
  location: 'Bengaluru',
  status: 'active',
  skills: ['Go', 'AWS'],
  certifications: ['AWS SA'],
  education: ['BSc CS'],
  experience_claims: ['Led team of 5'],
  cv_text: 'Curriculum vitae body',
  structured_cv: { name: 'Asha' },
  cv_file_name: 'asha.pdf',
};

function renderDetail() {
  return render(
    <MemoryRouter initialEntries={[`/interview/candidates/${CAND_ID}`]}>
      <Routes>
        <Route path="/interview/candidates/:id" element={<CandidateDetail />} />
      </Routes>
    </MemoryRouter>
  );
}

// helper to build an axios-like resolved response
const ok = (data, headers) => ({ data, headers });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.get.mockReset();
  mocks.post.mockReset();
});

describe('CandidateDetail', () => {
  it('shows the loading skeleton before data resolves', async () => {
    // never resolve so loading stays true on first render
    let resolveCandidate;
    mocks.get.mockImplementation((url) => {
      if (url.endsWith('/claims')) return Promise.resolve(ok({ claims: [] }));
      return new Promise((resolve) => {
        resolveCandidate = resolve;
      });
    });

    const { container } = renderDetail();

    // LoadingDetail renders skeletons (no candidate name yet)
    expect(screen.queryByText('Asha Rao')).not.toBeInTheDocument();
    expect(container.querySelector('section')).toBeTruthy();

    // flush so the component can settle and we don't leak the pending promise
    resolveCandidate?.(ok(baseCandidate));
    await waitFor(() => expect(screen.getByText('Asha Rao')).toBeInTheDocument());
  });

  it('renders candidate info, pills, and claims from the claims endpoint (.claims field)', async () => {
    mocks.get.mockImplementation((url) => {
      if (url.endsWith('/claims')) {
        return Promise.resolve(ok({ claims: ['Built API', 'Scaled DB'] }));
      }
      return Promise.resolve(ok(baseCandidate));
    });

    renderDetail();

    await waitFor(() => expect(screen.getByText('Asha Rao')).toBeInTheDocument());

    // subtitle / info grid
    expect(screen.getAllByText('asha@example.com').length).toBeGreaterThan(0);
    expect(screen.getByText('Bengaluru')).toBeInTheDocument();
    expect(screen.getByText('active')).toBeInTheDocument();

    // pills
    expect(screen.getByText('Go')).toBeInTheDocument();
    expect(screen.getByText('AWS SA')).toBeInTheDocument();

    // claims from endpoint take precedence over experience_claims
    expect(screen.getByText('Built API')).toBeInTheDocument();
    expect(screen.getByText('Scaled DB')).toBeInTheDocument();
    // claim review block numbers them
    expect(screen.getByText(/1\. Built API/)).toBeInTheDocument();
    expect(screen.getByText(/2\. Scaled DB/)).toBeInTheDocument();

    // structured cv json rendered
    expect(screen.getByText(/"name": "Asha"/)).toBeInTheDocument();

    // both candidate + claims endpoints were called
    expect(mocks.get).toHaveBeenCalledWith(`/api/v1/ta/candidates/${CAND_ID}`);
    expect(mocks.get).toHaveBeenCalledWith(`/api/v1/ta/candidates/${CAND_ID}/claims`);
  });

  it('reads claims from the .data field when .claims is absent', async () => {
    mocks.get.mockImplementation((url) => {
      if (url.endsWith('/claims')) return Promise.resolve(ok({ data: ['DataClaimA'] }));
      return Promise.resolve(ok(baseCandidate));
    });

    renderDetail();
    await waitFor(() => expect(screen.getByText('DataClaimA')).toBeInTheDocument());
  });

  it('reads claims from a raw array payload (neither .claims nor .data)', async () => {
    mocks.get.mockImplementation((url) => {
      if (url.endsWith('/claims')) return Promise.resolve(ok(['RawClaimX']));
      return Promise.resolve(ok(baseCandidate));
    });

    renderDetail();
    await waitFor(() => expect(screen.getByText('RawClaimX')).toBeInTheDocument());
  });

  it('falls back to candidate.experience_claims when the claims request is rejected', async () => {
    mocks.get.mockImplementation((url) => {
      if (url.endsWith('/claims')) return Promise.reject(new Error('claims boom'));
      return Promise.resolve(ok(baseCandidate));
    });

    renderDetail();
    await waitFor(() => expect(screen.getByText('Led team of 5')).toBeInTheDocument());
    expect(screen.getByText(/1\. Led team of 5/)).toBeInTheDocument();
  });

  it('shows the empty state and toasts when the candidate request fails', async () => {
    mocks.get.mockImplementation((url) => {
      if (url.endsWith('/claims')) return Promise.resolve(ok({ claims: [] }));
      return Promise.reject({ response: { data: { message: 'not allowed' } } });
    });

    renderDetail();

    await waitFor(() => expect(screen.getByText('Candidate not found')).toBeInTheDocument());
    expect(mocks.toastError).toHaveBeenCalledWith('not allowed');
  });

  it('uploads a CV file, toasts success, and reloads the candidate', async () => {
    mocks.get.mockImplementation((url) => {
      if (url.endsWith('/claims')) return Promise.resolve(ok({ claims: [] }));
      return Promise.resolve(ok(baseCandidate));
    });
    mocks.post.mockResolvedValue(ok({}));

    const { container } = renderDetail();
    await waitFor(() => expect(screen.getByText('Asha Rao')).toBeInTheDocument());

    const initialGetCalls = mocks.get.mock.calls.length;

    const fileInput = container.querySelector('input[type="file"]');
    const file = new File(['cv contents'], 'resume.pdf', { type: 'application/pdf' });
    await userEvent.upload(fileInput, file);

    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith('CV uploaded and extracted')
    );

    // posted to the upload endpoint with multipart headers + FormData
    const uploadCall = mocks.post.mock.calls.find(([url]) => url.endsWith('/cv-upload'));
    expect(uploadCall).toBeTruthy();
    expect(uploadCall[1]).toBeInstanceOf(FormData);
    expect(uploadCall[1].get('file')).toBeInstanceOf(File);
    expect(uploadCall[2]).toEqual({ headers: { 'Content-Type': 'multipart/form-data' } });

    // load() re-ran -> more GET calls than before
    await waitFor(() => expect(mocks.get.mock.calls.length).toBeGreaterThan(initialGetCalls));
  });

  it('does nothing when the file input change has no file selected', async () => {
    mocks.get.mockImplementation((url) => {
      if (url.endsWith('/claims')) return Promise.resolve(ok({ claims: [] }));
      return Promise.resolve(ok(baseCandidate));
    });

    const { container } = renderDetail();
    await waitFor(() => expect(screen.getByText('Asha Rao')).toBeInTheDocument());

    const fileInput = container.querySelector('input[type="file"]');
    // fire change with empty file list -> early return, no post
    fileInput.dispatchEvent(new Event('change', { bubbles: true }));

    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('toasts an error when CV upload fails', async () => {
    mocks.get.mockImplementation((url) => {
      if (url.endsWith('/claims')) return Promise.resolve(ok({ claims: [] }));
      return Promise.resolve(ok(baseCandidate));
    });
    mocks.post.mockRejectedValue({ response: { data: { error: 'upload failed' } } });

    const { container } = renderDetail();
    await waitFor(() => expect(screen.getByText('Asha Rao')).toBeInTheDocument());

    const fileInput = container.querySelector('input[type="file"]');
    const file = new File(['x'], 'resume.pdf', { type: 'application/pdf' });
    await userEvent.upload(fileInput, file);

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('upload failed'));
  });

  it('clicking the Upload CV button opens the hidden file input', async () => {
    mocks.get.mockImplementation((url) => {
      if (url.endsWith('/claims')) return Promise.resolve(ok({ claims: [] }));
      return Promise.resolve(ok(baseCandidate));
    });

    const { container } = renderDetail();
    await waitFor(() => expect(screen.getByText('Asha Rao')).toBeInTheDocument());

    const fileInput = container.querySelector('input[type="file"]');
    const inputClick = vi.spyOn(fileInput, 'click').mockImplementation(() => {});

    await userEvent.click(screen.getByRole('button', { name: /Upload CV/i }));

    expect(inputClick).toHaveBeenCalled();
    inputClick.mockRestore();
  });

  it('extracts the CV, toasts success, and reloads', async () => {
    mocks.get.mockImplementation((url) => {
      if (url.endsWith('/claims')) return Promise.resolve(ok({ claims: [] }));
      return Promise.resolve(ok(baseCandidate));
    });
    mocks.post.mockResolvedValue(ok({}));

    renderDetail();
    await waitFor(() => expect(screen.getByText('Asha Rao')).toBeInTheDocument());

    await userEvent.click(screen.getByRole('button', { name: /Extract/i }));

    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('CV extraction refreshed'));
    expect(mocks.post).toHaveBeenCalledWith(`/api/v1/ta/candidates/${CAND_ID}/extract`);
  });

  it('toasts a fallback message when extract fails with no response payload', async () => {
    mocks.get.mockImplementation((url) => {
      if (url.endsWith('/claims')) return Promise.resolve(ok({ claims: [] }));
      return Promise.resolve(ok(baseCandidate));
    });
    mocks.post.mockRejectedValue({}); // no response / message -> fallback used

    renderDetail();
    await waitFor(() => expect(screen.getByText('Asha Rao')).toBeInTheDocument());

    await userEvent.click(screen.getByRole('button', { name: /Extract/i }));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Failed to extract CV'));
  });

  it('hides the Download CV button for non-mynexthire candidates', async () => {
    mocks.get.mockImplementation((url) => {
      if (url.endsWith('/claims')) return Promise.resolve(ok({ claims: [] }));
      return Promise.resolve(ok(baseCandidate)); // no external_source
    });

    renderDetail();
    await waitFor(() => expect(screen.getByText('Asha Rao')).toBeInTheDocument());

    expect(screen.queryByRole('button', { name: /Download CV/i })).not.toBeInTheDocument();
  });

  it('downloads the CV for a mynexthire candidate (success path)', async () => {
    const mnhCandidate = {
      ...baseCandidate,
      external_source: 'mynexthire',
      resume_url: 'https://mnh/resume',
    };

    const blob = new Blob(['pdf bytes'], { type: 'application/pdf' });
    mocks.get.mockImplementation((url) => {
      if (url.endsWith('/claims')) return Promise.resolve(ok({ claims: [] }));
      if (url.endsWith('/cv-download')) {
        return Promise.resolve({
          data: blob,
          headers: { 'content-type': 'application/pdf', 'x-aziron-file-name': 'Asha%20CV.pdf' },
        });
      }
      return Promise.resolve(ok(mnhCandidate));
    });

    const createObjectURL = vi.fn(() => 'blob:mock');
    const revokeObjectURL = vi.fn();
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    try {
      renderDetail();
      await waitFor(() => expect(screen.getByText('Asha Rao')).toBeInTheDocument());

      const downloadBtn = screen.getByRole('button', { name: /Download CV/i });
      await userEvent.click(downloadBtn);

      await waitFor(() =>
        expect(mocks.get).toHaveBeenCalledWith(
          `/api/v1/ta/candidates/${CAND_ID}/cv-download`,
          { responseType: 'blob' }
        )
      );
      await waitFor(() => expect(createObjectURL).toHaveBeenCalledWith(blob));
      expect(clickSpy).toHaveBeenCalled();
      // no error toast on success
      expect(mocks.toastError).not.toHaveBeenCalled();
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
      clickSpy.mockRestore();
    }
  });

  it('toasts an error when the CV download fails', async () => {
    const mnhCandidate = {
      ...baseCandidate,
      external_source: 'mynexthire',
      cv_file_name: 'asha.pdf',
    };

    mocks.get.mockImplementation((url) => {
      if (url.endsWith('/claims')) return Promise.resolve(ok({ claims: [] }));
      if (url.endsWith('/cv-download')) return Promise.reject(new Error('download boom'));
      return Promise.resolve(ok(mnhCandidate));
    });

    renderDetail();
    await waitFor(() => expect(screen.getByText('Asha Rao')).toBeInTheDocument());

    await userEvent.click(screen.getByRole('button', { name: /Download CV/i }));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('download boom'));
  });

  it('renders fallback values and resume_text when primary fields are missing', async () => {
    const sparse = {
      id: CAND_ID,
      // no name -> "Candidate" title fallback
      resume_text: 'Resume fallback body',
      resume_url: 'https://example/resume',
    };
    mocks.get.mockImplementation((url) => {
      if (url.endsWith('/claims')) return Promise.resolve(ok({ claims: [] }));
      return Promise.resolve(ok(sparse));
    });

    renderDetail();

    await waitFor(() => expect(screen.getByText('Candidate')).toBeInTheDocument());
    // resume_text used when cv_text absent
    expect(screen.getByText('Resume fallback body')).toBeInTheDocument();
    // empty-claims hint shown
    expect(
      screen.getByText('No extracted claims yet. Upload or extract the CV first.')
    ).toBeInTheDocument();
  });
});
