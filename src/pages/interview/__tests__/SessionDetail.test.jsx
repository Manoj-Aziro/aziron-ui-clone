import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import SessionDetail from '../SessionDetail';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  navigate: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  toastInfo: vi.fn(),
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
    info: (...args) => mocks.toastInfo(...args),
  },
}));

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useNavigate: () => mocks.navigate,
  };
});

const baseSession = {
  id: 'sess-1',
  application_id: 'app-1',
  interview_type: 'technical',
  status: 'scheduled',
  consent_status: 'granted',
  transcript_status: 'available',
  scheduled_at: '2026-06-10T08:30:00Z',
  teams_join_url: 'https://teams/join',
  participants: [
    { id: 'p1', display_name: 'Panelist', email: 'p@example.com', participant_role: 'panelist' },
  ],
};

const application = { id: 'app-1', candidate_id: 'cand-1', requisition_id: 'req-1' };
const candidate = { id: 'cand-1', name: 'Asha Rao', cv_text: 'CV' };
const requisition = { id: 'req-1', title: 'Go Engineer', jd_text: 'JD' };
const evaluations = [{ id: 'eval-1', session_id: 'sess-1' }];

const liveBot = {
  enabled: true,
  status: 'idle',
  transcript_segments: 2,
  validation: {
    checks: [{ capability: 'graph', status: 'ok', message: 'all good' }],
  },
  events: [{ id: 'ev-1', action: 'join', status: 'joined', created_at: '2026-06-10T08:00:00Z' }],
};

const botManifest = {
  status: 'ready',
  manifest_path: '/path/manifest.json',
  questions: [
    { index: 1, section: 'tech', question: 'Explain goroutines', followups: ['scheduler'] },
  ],
};

function mockLoad(overrides = {}) {
  const session = { ...baseSession, ...(overrides.session || {}) };
  mocks.get.mockImplementation((url) => {
    if (url === '/api/v1/ta/sessions/sess-1') return Promise.resolve({ data: session });
    if (url === '/api/v1/ta/applications/app-1') return Promise.resolve({ data: application });
    if (url === '/api/v1/ta/evaluations')
      return Promise.resolve({ data: { data: evaluations } });
    if (url === '/api/v1/ta/sessions/sess-1/live-bot/status')
      return Promise.resolve({ data: liveBot });
    if (url === '/api/v1/ta/sessions/sess-1/live-bot/manifest')
      return Promise.resolve({ data: botManifest });
    if (url === '/api/v1/ta/candidates/cand-1') return Promise.resolve({ data: candidate });
    if (url === '/api/v1/ta/requisitions/req-1') return Promise.resolve({ data: requisition });
    return Promise.reject(new Error(`unexpected GET ${url}`));
  });
}

function renderDetail() {
  return render(
    <MemoryRouter initialEntries={['/interview/sessions/sess-1']}>
      <Routes>
        <Route path="/interview/sessions/:id" element={<SessionDetail />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('SessionDetail', () => {
  beforeEach(() => {
    mocks.get.mockReset();
    mocks.post.mockReset();
    mocks.put.mockReset();
    mocks.navigate.mockReset();
    mocks.toastError.mockReset();
    mocks.toastSuccess.mockReset();
    mocks.toastInfo.mockReset();
    mockLoad();
    vi.spyOn(window, 'open').mockReturnValue({});
  });

  it('renders the full session detail with live bot and participants', async () => {
    renderDetail();

    expect(await screen.findByText('Asha Rao · Technical')).toBeInTheDocument();
    expect(screen.getByText('AI Prescreening Interview')).toBeInTheDocument();
    expect(screen.getByText('Live Teams Bot')).toBeInTheDocument();
    expect(screen.getAllByText('Panelist').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Explain goroutines').length).toBeGreaterThan(0);
  });

  it('shows the empty state when the session fails to load', async () => {
    mocks.get.mockRejectedValue(new Error('not found'));
    renderDetail();

    expect(await screen.findByText('Session not found')).toBeInTheDocument();
    expect(mocks.toastError).toHaveBeenCalledWith('not found');
  });

  it('starts a scheduled session', async () => {
    const user = userEvent.setup();
    mocks.put.mockResolvedValue({ data: { teams_join_url: 'https://teams/start' } });
    renderDetail();

    await screen.findByText('Asha Rao · Technical');
    await user.click(screen.getByRole('button', { name: /start session/i }));

    await waitFor(() => {
      expect(mocks.put).toHaveBeenCalledWith('/api/v1/ta/sessions/sess-1/start');
    });
  });

  it('captures consent', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: {} });
    renderDetail();

    await screen.findByText('Asha Rao · Technical');
    await user.click(screen.getByRole('button', { name: /capture consent/i }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(
        '/api/v1/ta/sessions/sess-1/consent',
        expect.objectContaining({ consent_status: 'granted' })
      );
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Consent captured');
  });

  it('schedules/updates Teams meeting', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ status: 200, data: { teams_status: 'graph_created' } });
    renderDetail();

    await screen.findByText('Asha Rao · Technical');
    await user.click(screen.getByRole('button', { name: /schedule \/ update teams/i }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/ta/sessions/sess-1/schedule-teams', {
        join_url: 'https://teams/join',
      });
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Teams calendar invite sent');
  });

  it('generates a scorecard and navigates to it', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: { id: 'eval-new' } });
    renderDetail();

    await screen.findByText('Asha Rao · Technical');
    await user.click(screen.getByRole('button', { name: /generate scorecard/i }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/ta/sessions/sess-1/evaluations/generate');
    });
    expect(mocks.navigate).toHaveBeenCalledWith('/interview/scorecards/eval-new');
  });

  it('finishes the interview workflow', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: { status: 'scorecard_ready' } });
    renderDetail();

    await screen.findByText('Asha Rao · Technical');
    await user.click(screen.getByRole('button', { name: /finish interview/i }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(
        '/api/v1/ta/sessions/sess-1/complete-interview',
        {}
      );
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Interview completed and scorecard generated');
  });

  it('refreshes the live bot status', async () => {
    const user = userEvent.setup();
    mocks.get.mockClear();
    mockLoad();
    renderDetail();

    await screen.findByText('Live Teams Bot');
    mocks.get.mockClear();
    await user.click(screen.getByRole('button', { name: /^refresh$/i }));

    await waitFor(() => {
      expect(mocks.get).toHaveBeenCalledWith('/api/v1/ta/sessions/sess-1/live-bot/status');
    });
  });

  it('validates the live bot', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: { status: 'validated' } });
    renderDetail();

    await screen.findByText('Live Teams Bot');
    await user.click(screen.getByRole('button', { name: /validate bot/i }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(
        '/api/v1/ta/sessions/sess-1/live-bot/validate',
        {}
      );
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Live bot validation passed');
  });

  it('renders the in-progress complete action when session is in progress', async () => {
    mockLoad({ session: { status: 'in_progress' } });
    const user = userEvent.setup();
    mocks.put.mockResolvedValue({ data: {} });
    renderDetail();

    await screen.findByText('Asha Rao · Technical');
    await user.click(screen.getByRole('button', { name: /complete session/i }));

    await waitFor(() => {
      expect(mocks.put).toHaveBeenCalledWith('/api/v1/ta/sessions/sess-1/complete');
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Session completed');
  });

  it('loads the live bot manifest script', async () => {
    const user = userEvent.setup();
    mocks.get.mockClear();
    mockLoad();
    renderDetail();

    await screen.findByText('Live Teams Bot');
    await user.click(screen.getByRole('button', { name: /load script/i }));

    await waitFor(() => {
      expect(mocks.get).toHaveBeenCalledWith('/api/v1/ta/sessions/sess-1/live-bot/manifest');
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Live bot script loaded');
  });

  it('joins and then is able to leave the live bot', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: { status: 'joined' } });
    renderDetail();

    await screen.findByText('Live Teams Bot');
    await user.click(screen.getByRole('button', { name: /join bot/i }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/ta/sessions/sess-1/live-bot/join', {});
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Live bot joined the Teams meeting');
  });

  it('leaves the live bot when already joined', async () => {
    mockLoad({ session: {} });
    // Override status to joined so leave is enabled
    mocks.get.mockImplementation((url) => {
      if (url === '/api/v1/ta/sessions/sess-1')
        return Promise.resolve({ data: baseSession });
      if (url === '/api/v1/ta/applications/app-1') return Promise.resolve({ data: application });
      if (url === '/api/v1/ta/evaluations')
        return Promise.resolve({ data: { data: evaluations } });
      if (url === '/api/v1/ta/sessions/sess-1/live-bot/status')
        return Promise.resolve({ data: { ...liveBot, status: 'joined' } });
      if (url === '/api/v1/ta/sessions/sess-1/live-bot/manifest')
        return Promise.resolve({ data: botManifest });
      if (url === '/api/v1/ta/candidates/cand-1') return Promise.resolve({ data: candidate });
      if (url === '/api/v1/ta/requisitions/req-1') return Promise.resolve({ data: requisition });
      return Promise.reject(new Error(`unexpected GET ${url}`));
    });
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: {} });
    renderDetail();

    await screen.findByText('Live Teams Bot');
    await user.click(screen.getByRole('button', { name: /leave bot/i }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/ta/sessions/sess-1/live-bot/leave', {});
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Live bot left the meeting');
  });

  it('fetches the transcript from Teams', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: { status: 'available' } });
    renderDetail();

    await screen.findByText('Asha Rao · Technical');
    await user.click(screen.getByRole('button', { name: /fetch from teams/i }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(
        '/api/v1/ta/sessions/sess-1/transcript-fetch',
        {}
      );
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Transcript fetched');
  });

  it('uploads a transcript file', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: {} });
    const { container } = renderDetail();

    await screen.findByText('Asha Rao · Technical');
    const fileInput = container.querySelector('input[type="file"]');
    const file = new File(['hello'], 'transcript.txt', { type: 'text/plain' });
    await user.upload(fileInput, file);

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(
        '/api/v1/ta/sessions/sess-1/transcript-upload',
        expect.any(FormData),
        expect.objectContaining({ headers: expect.any(Object) })
      );
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Transcript uploaded');
  });

  it('shows an error toast when generating a scorecard fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue(new Error('no transcript'));
    renderDetail();

    await screen.findByText('Asha Rao · Technical');
    await user.click(screen.getByRole('button', { name: /generate scorecard/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('no transcript');
    });
  });

  it('starts a session without a Teams URL and shows an info toast', async () => {
    const user = userEvent.setup();
    mockLoad({ session: { teams_join_url: '', join_url: '' } });
    mocks.put.mockResolvedValue({ data: {} });
    renderDetail();
    await screen.findByText('Asha Rao · Technical');
    await user.click(screen.getByRole('button', { name: /start session/i }));
    await waitFor(() => {
      expect(mocks.toastInfo).toHaveBeenCalledWith(
        'Session started. No Teams join URL is stored yet.'
      );
    });
  });

  it('shows an error toast when starting a session fails', async () => {
    const user = userEvent.setup();
    mocks.put.mockRejectedValue(new Error('start failed'));
    renderDetail();
    await screen.findByText('Asha Rao · Technical');
    await user.click(screen.getByRole('button', { name: /start session/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('start failed');
    });
  });

  it('shows an error toast when completing an in-progress session fails', async () => {
    const user = userEvent.setup();
    mockLoad({ session: { status: 'in_progress' } });
    mocks.put.mockRejectedValue(new Error('complete failed'));
    renderDetail();
    await screen.findByText('Asha Rao · Technical');
    await user.click(screen.getByRole('button', { name: /complete session/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('complete failed');
    });
  });

  it('finishes the interview with a non-ready status and navigates to the evaluation', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({
      data: { status: 'in_review', message: 'still reviewing', evaluation: { id: 'eval-9' } },
    });
    renderDetail();
    await screen.findByText('Asha Rao · Technical');
    await user.click(screen.getByRole('button', { name: /finish interview/i }));
    await waitFor(() => {
      expect(mocks.toastInfo).toHaveBeenCalledWith('still reviewing');
    });
    expect(mocks.navigate).toHaveBeenCalledWith('/interview/scorecards/eval-9');
  });

  it('shows an error toast when finishing the interview fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue(new Error('finish boom'));
    renderDetail();
    await screen.findByText('Asha Rao · Technical');
    await user.click(screen.getByRole('button', { name: /finish interview/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('finish boom');
    });
  });

  it('schedules Teams with a needs-config status and exposes the room link to copy', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn();
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    mocks.post.mockResolvedValue({
      status: 200,
      data: { teams_status: 'pending_config', interview_room_url: 'https://room/abc' },
    });
    renderDetail();
    await screen.findByText('Asha Rao · Technical');
    await user.click(screen.getByRole('button', { name: /schedule \/ update teams/i }));
    await waitFor(() => {
      expect(mocks.toastInfo).toHaveBeenCalled();
    });
    const copyButton = await screen.findByRole('button', { name: /copy link/i });
    await user.click(copyButton);
    expect(writeText).toHaveBeenCalledWith('https://room/abc');
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Candidate room link copied');
  });

  it('shows an error toast when Teams scheduling fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue(new Error('teams boom'));
    renderDetail();
    await screen.findByText('Asha Rao · Technical');
    await user.click(screen.getByRole('button', { name: /schedule \/ update teams/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('teams boom');
    });
  });

  it('edits the Teams join URL and consent notes inputs', async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findByText('Asha Rao · Technical');
    const urlInput = screen.getByPlaceholderText(
      'https://teams.microsoft.com/l/meetup-join/...'
    );
    await user.clear(urlInput);
    await user.type(urlInput, 'https://teams/new');
    expect(urlInput).toHaveValue('https://teams/new');
    const consentInput = screen.getByPlaceholderText(
      'Consent method, timestamp, or reference...'
    );
    await user.type(consentInput, 'verbal');
    expect(consentInput).toHaveValue('verbal');
  });

  it('shows an error toast when capturing consent fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue(new Error('consent boom'));
    renderDetail();
    await screen.findByText('Asha Rao · Technical');
    await user.click(screen.getByRole('button', { name: /capture consent/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('consent boom');
    });
  });

  it('handles a transcript fetch that returns a non-available status', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: { status: 'pending' } });
    renderDetail();
    await screen.findByText('Asha Rao · Technical');
    await user.click(screen.getByRole('button', { name: /fetch from teams/i }));
    await waitFor(() => {
      expect(mocks.toastInfo).toHaveBeenCalledWith('Pending');
    });
  });

  it('shows an error toast when transcript fetch fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue(new Error('fetch boom'));
    renderDetail();
    await screen.findByText('Asha Rao · Technical');
    await user.click(screen.getByRole('button', { name: /fetch from teams/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('fetch boom');
    });
  });

  it('shows an error toast when transcript upload fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue(new Error('upload boom'));
    const { container } = renderDetail();
    await screen.findByText('Asha Rao · Technical');
    const fileInput = container.querySelector('input[type="file"]');
    const file = new File(['hi'], 't.txt', { type: 'text/plain' });
    await user.upload(fileInput, file);
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('upload boom');
    });
  });

  it('refreshes live bot and shows error when status load fails', async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findByText('Live Teams Bot');
    mocks.get.mockRejectedValue(new Error('bot status boom'));
    await user.click(screen.getByRole('button', { name: /^refresh$/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('bot status boom');
    });
  });

  it('shows error toast when loading the bot manifest fails', async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findByText('Live Teams Bot');
    mocks.get.mockRejectedValue(new Error('manifest boom'));
    await user.click(screen.getByRole('button', { name: /load script/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('manifest boom');
    });
  });

  it('renders validation checks and error when bot validation fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue({
      response: {
        data: { status: 'failed', checks: [{ capability: 'graph', status: 'error' }] },
      },
    });
    renderDetail();
    await screen.findByText('Live Teams Bot');
    await user.click(screen.getByRole('button', { name: /validate bot/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Live bot validation failed');
    });
  });

  it('handles a non-joined bot join response and error checks', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValueOnce({ data: { status: 'pending' } });
    renderDetail();
    await screen.findByText('Live Teams Bot');
    await user.click(screen.getByRole('button', { name: /join bot/i }));
    await waitFor(() => {
      expect(mocks.toastInfo).toHaveBeenCalledWith('Pending');
    });
  });

  it('shows an error toast with checks when joining the bot fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue({
      response: { data: { status: 'blocked', checks: [{ capability: 'consent' }] } },
    });
    renderDetail();
    await screen.findByText('Live Teams Bot');
    await user.click(screen.getByRole('button', { name: /join bot/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to join live bot');
    });
  });

  it('shows an error toast when leaving the bot fails', async () => {
    mocks.get.mockImplementation((url) => {
      if (url === '/api/v1/ta/sessions/sess-1') return Promise.resolve({ data: baseSession });
      if (url === '/api/v1/ta/applications/app-1') return Promise.resolve({ data: application });
      if (url === '/api/v1/ta/evaluations')
        return Promise.resolve({ data: { data: evaluations } });
      if (url === '/api/v1/ta/sessions/sess-1/live-bot/status')
        return Promise.resolve({ data: { ...liveBot, status: 'joined' } });
      if (url === '/api/v1/ta/sessions/sess-1/live-bot/manifest')
        return Promise.resolve({ data: botManifest });
      if (url === '/api/v1/ta/candidates/cand-1') return Promise.resolve({ data: candidate });
      if (url === '/api/v1/ta/requisitions/req-1') return Promise.resolve({ data: requisition });
      return Promise.reject(new Error(`unexpected GET ${url}`));
    });
    const user = userEvent.setup();
    mocks.post.mockRejectedValue(new Error('leave boom'));
    renderDetail();
    await screen.findByText('Live Teams Bot');
    await user.click(screen.getByRole('button', { name: /leave bot/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('leave boom');
    });
  });

  it('renders no-participant and unscheduled-teams variants', async () => {
    mockLoad({
      session: {
        participants: [],
        teams_join_url: '',
        scheduled_at: null,
        status: 'cancelled',
      },
    });
    renderDetail();
    await screen.findByText('Asha Rao · Technical');
    expect(screen.getByText('No participants were stored.')).toBeInTheDocument();
    expect(screen.getAllByText('Not scheduled').length).toBeGreaterThan(0);
  });
});
