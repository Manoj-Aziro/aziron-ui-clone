import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ScorecardDetail from '../ScorecardDetail';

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

const evaluation = {
  id: 'eval-1',
  session_id: 'session-1',
  application_id: 'app-1',
  overall_score: 82,
  confidence: 0.8,
  recommendation: 'yes',
  reviewer_status: 'finalized',
  reviewer_notes: 'Human reviewed.',
  prompt_version: 'ta-scorecard-v1',
  model_provider: 'aziron-llm',
  model_version: 'model-v1',
  scorecard: {
    dimensions: [{ name: 'required_skill_fit', score: 20, weight: 25 }],
  },
  evidence: [],
  risk_flags: [],
};

const application = {
  id: 'app-1',
  candidate_id: 'candidate-1',
  requisition_id: 'req-1',
  external_source: 'mynexthire',
  external_id: 'mnh-app-1',
};

function renderScorecardDetail() {
  return render(
    <MemoryRouter initialEntries={['/interview/scorecards/eval-1']}>
      <Routes>
        <Route path="/interview/scorecards/:id" element={<ScorecardDetail />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('ScorecardDetail', () => {
  beforeEach(() => {
    mocks.get.mockImplementation((url) => {
      switch (url) {
        case '/api/v1/ta/evaluations/eval-1':
          return Promise.resolve({ data: evaluation });
        case '/api/v1/ta/applications/app-1':
          return Promise.resolve({ data: application });
        case '/api/v1/ta/sessions/session-1':
          return Promise.resolve({ data: { id: 'session-1', application_id: 'app-1' } });
        case '/api/v1/ta/candidates/candidate-1':
          return Promise.resolve({ data: { id: 'candidate-1', name: 'Asha Rao', cv_text: '' } });
        case '/api/v1/ta/requisitions/req-1':
          return Promise.resolve({ data: { id: 'req-1', title: 'Go Engineer', jd_text: '' } });
        default:
          return Promise.reject(new Error(`unexpected GET ${url}`));
      }
    });
    mocks.post.mockResolvedValue({
      data: {
        id: 'push-1',
        provider: 'mynexthire',
        status: 'pushed',
        response: { status: 'accepted' },
      },
    });
  });

  it('pushes a finalized external scorecard to the source ATS', async () => {
    const user = userEvent.setup();

    renderScorecardDetail();

    await screen.findByText('ATS Pushback');
    const pushButton = screen.getByRole('button', { name: /push to ats/i });

    expect(pushButton).toBeEnabled();

    await user.click(pushButton);

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/ta/evaluations/eval-1/push-ats', {
        provider: 'mynexthire',
      });
    });
    expect(await screen.findByText('Pushed')).toBeInTheDocument();
  });
});
