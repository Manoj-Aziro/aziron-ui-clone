import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import SessionDetail from '../SessionDetail';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  toastInfo: vi.fn(),
  navigate: vi.fn(),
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

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mocks.navigate,
  };
});

const SESSION_ID = 'session-1';
const APP_ID = 'app-1';
const CANDIDATE_ID = 'cand-1';
const REQ_ID = 'req-1';

const URLS = {
  session: `/api/v1/ta/sessions/${SESSION_ID}`,
  application: `/api/v1/ta/applications/${APP_ID}`,
  evaluations: '/api/v1/ta/evaluations',
  botStatus: `/api/v1/ta/sessions/${SESSION_ID}/live-bot/status`,
  botManifest: `/api/v1/ta/sessions/${SESSION_ID}/live-bot/manifest`,
  candidate: `/api/v1/ta/candidates/${CANDIDATE_ID}`,
  requisition: `/api/v1/ta/requisitions/${REQ_ID}`,
  start: `/api/v1/ta/sessions/${SESSION_ID}/start`,
  complete: `/api/v1/ta/sessions/${SESSION_ID}/complete`,
  completeInterview: `/api/v1/ta/sessions/${SESSION_ID}/complete-interview`,
  scheduleTeams: `/api/v1/ta/sessions/${SESSION_ID}/schedule-teams`,
  consent: `/api/v1/ta/sessions/${SESSION_ID}/consent`,
  transcriptUpload: `/api/v1/ta/sessions/${SESSION_ID}/transcript-upload`,
  transcriptFetch: `/api/v1/ta/sessions/${SESSION_ID}/transcript-fetch`,
  generateEval: `/api/v1/ta/sessions/${SESSION_ID}/evaluations/generate`,
  botValidate: `/api/v1/ta/sessions/${SESSION_ID}/live-bot/validate`,
  botJoin: `/api/v1/ta/sessions/${SESSION_ID}/live-bot/join`,
  botLeave: `/api/v1/ta/sessions/${SESSION_ID}/live-bot/leave`,
};

function defaultSession(overrides = {}) {
  return {
    id: SESSION_ID,
    application_id: APP_ID,
    interview_type: 'technical_screen',
    status: 'scheduled',
    consent_status: 'pending',
    transcript_status: 'pending',
    teams_join_url: '',
    join_url: '',
    scheduled_at: '2026-06-17T10:00:00Z',
    participants: [],
    ...overrides,
  };
}

const candidate = { id: CANDIDATE_ID, name: 'Asha Rao', cv_text: 'CV body' };
const requisition = { id: REQ_ID, title: 'Senior Engineer', jd_text: 'JD body' };

// Build a GET handler from a config map. Missing entries fall back to safe defaults.
function makeGetHandler({
  session = defaultSession(),
  app = { id: APP_ID, candidate_id: CANDIDATE_ID, requisition_id: REQ_ID },
  evaluations = { data: [] },
  liveBot = { data: null },
  manifest = { data: null },
  cand = candidate,
  req = requisition,
} = {}) {
  return (url) => {
    switch (url) {
      case URLS.session:
        return Promise.resolve({ data: session });
      case URLS.application:
        return Promise.resolve({ data: app });
      case URLS.evaluations:
        return Promise.resolve(evaluations);
      case URLS.botStatus:
        return liveBot instanceof Error ? Promise.reject(liveBot) : Promise.resolve(liveBot);
      case URLS.botManifest:
        return manifest instanceof Error ? Promise.reject(manifest) : Promise.resolve(manifest);
      case URLS.candidate:
        return Promise.resolve({ data: cand });
      case URLS.requisition:
        return Promise.resolve({ data: req });
      default:
        return Promise.reject(new Error(`unexpected GET ${url}`));
    }
  };
}

function renderDetail() {
  return render(
    <MemoryRouter initialEntries={[`/interview/sessions/${SESSION_ID}`]}>
      <Routes>
        <Route path="/interview/sessions/:id" element={<SessionDetail />} />
      </Routes>
    </MemoryRouter>
  );
}

let openSpy;
let writeTextSpy;

beforeEach(() => {
  vi.clearAllMocks();
  openSpy = vi.fn().mockReturnValue({});
  window.open = openSpy;
  writeTextSpy = vi.fn().mockResolvedValue(undefined);
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(writeTextSpy);
  } else {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextSpy },
    });
  }
  mocks.get.mockImplementation(makeGetHandler());
  mocks.post.mockResolvedValue({ data: {} });
  mocks.put.mockResolvedValue({ data: {} });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('SessionDetail - loading and error states', () => {
  it('shows loading skeleton then renders the session header', async () => {
    renderDetail();
    expect(await screen.findByText(/Asha Rao · Technical Screen/)).toBeInTheDocument();
    expect(screen.getByText('Senior Engineer')).toBeInTheDocument();
  });

  it('shows empty state and a toast when session load fails', async () => {
    mocks.get.mockImplementation((url) => {
      if (url === URLS.session) {
        return Promise.reject({ response: { data: { message: 'boom' } } });
      }
      return Promise.resolve({ data: {} });
    });
    renderDetail();
    expect(await screen.findByText('Session not found')).toBeInTheDocument();
    expect(mocks.toastError).toHaveBeenCalledWith('boom');
  });

  it('falls back to join_url when teams_join_url missing and tolerates bot endpoint failures', async () => {
    mocks.get.mockImplementation(
      makeGetHandler({
        session: defaultSession({ teams_join_url: '', join_url: 'https://join.example/x' }),
        liveBot: new Error('no bot'),
        manifest: new Error('no manifest'),
      })
    );
    renderDetail();
    await screen.findByText(/Asha Rao/);
    const input = screen.getByPlaceholderText(/teams.microsoft.com/i);
    expect(input).toHaveValue('https://join.example/x');
  });
});

describe('SessionDetail - lifecycle actions', () => {
  it('starts a session, opens Teams from session url and reloads', async () => {
    const user = userEvent.setup();
    mocks.get.mockImplementation(
      makeGetHandler({
        session: defaultSession({ status: 'scheduled', teams_join_url: 'https://teams/abc' }),
      })
    );
    mocks.put.mockResolvedValue({ data: { teams_join_url: 'https://teams/abc' } });
    renderDetail();
    await screen.findByText(/Asha Rao/);

    await user.click(screen.getByRole('button', { name: /Start Session/i }));

    await waitFor(() => {
      expect(mocks.put).toHaveBeenCalledWith(URLS.start);
    });
    expect(openSpy).toHaveBeenCalledWith('https://teams/abc', '_blank', 'noopener,noreferrer');
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Session started and Teams opened');
  });

  it('informs the user when no Teams join url is available on start', async () => {
    const user = userEvent.setup();
    mocks.get.mockImplementation(
      makeGetHandler({
        session: defaultSession({ status: 'scheduled', teams_join_url: '', join_url: '' }),
      })
    );
    mocks.put.mockResolvedValue({ data: {} });
    renderDetail();
    await screen.findByText(/Asha Rao/);

    await user.click(screen.getByRole('button', { name: /Start Session/i }));

    await waitFor(() => {
      expect(mocks.toastInfo).toHaveBeenCalledWith(
        'Session started. No Teams join URL is stored yet.'
      );
    });
    expect(openSpy).not.toHaveBeenCalled();
  });

  it('surfaces a toast error when start fails', async () => {
    const user = userEvent.setup();
    mocks.get.mockImplementation(
      makeGetHandler({ session: defaultSession({ status: 'scheduled' }) })
    );
    mocks.put.mockRejectedValueOnce({ response: { data: { error: 'cannot start' } } });
    renderDetail();
    await screen.findByText(/Asha Rao/);

    await user.click(screen.getByRole('button', { name: /Start Session/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('cannot start');
    });
  });

  it('completes an in-progress session', async () => {
    const user = userEvent.setup();
    mocks.get.mockImplementation(
      makeGetHandler({ session: defaultSession({ status: 'in_progress' }) })
    );
    renderDetail();
    await screen.findByText(/Asha Rao/);

    await user.click(screen.getByRole('button', { name: /Complete Session/i }));
    await waitFor(() => {
      expect(mocks.put).toHaveBeenCalledWith(URLS.complete);
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Session completed');
  });

  it('shows error toast when completing session fails', async () => {
    const user = userEvent.setup();
    mocks.get.mockImplementation(
      makeGetHandler({ session: defaultSession({ status: 'in_progress' }) })
    );
    mocks.put.mockRejectedValueOnce(new Error('complete failed'));
    renderDetail();
    await screen.findByText(/Asha Rao/);

    await user.click(screen.getByRole('button', { name: /Complete Session/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('complete failed');
    });
  });
});

describe('SessionDetail - finish interview workflow', () => {
  it('finishes interview, shows scorecard-ready success and navigates to scorecard', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValueOnce({
      data: { status: 'scorecard_ready', evaluation: { id: 'eval-99' } },
    });
    renderDetail();
    await screen.findByText(/Asha Rao/);

    await user.click(screen.getByRole('button', { name: /Finish Interview/i }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(URLS.completeInterview, {});
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      'Interview completed and scorecard generated'
    );
    expect(mocks.navigate).toHaveBeenCalledWith('/interview/scorecards/eval-99');
  });

  it('shows info toast with message when finish does not produce a scorecard', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValueOnce({
      data: { status: 'pending_review', message: 'Needs review' },
    });
    renderDetail();
    await screen.findByText(/Asha Rao/);

    await user.click(screen.getByRole('button', { name: /Finish Interview/i }));
    await waitFor(() => {
      expect(mocks.toastInfo).toHaveBeenCalledWith('Needs review');
    });
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('falls back to formatted status when finish has no message', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValueOnce({ data: { status: 'awaiting_consent' } });
    renderDetail();
    await screen.findByText(/Asha Rao/);

    await user.click(screen.getByRole('button', { name: /Finish Interview/i }));
    await waitFor(() => {
      expect(mocks.toastInfo).toHaveBeenCalledWith('Awaiting Consent');
    });
  });

  it('shows error toast when finish interview fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValueOnce(new Error('finish broke'));
    renderDetail();
    await screen.findByText(/Asha Rao/);

    await user.click(screen.getByRole('button', { name: /Finish Interview/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('finish broke');
    });
  });
});

describe('SessionDetail - Teams scheduling', () => {
  it('schedules Teams successfully (graph_created) and exposes room link', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValueOnce({
      status: 200,
      data: { teams_status: 'graph_created', interview_room_url: 'https://room/abc' },
    });
    renderDetail();
    await screen.findByText(/Asha Rao/);

    await user.click(
      screen.getByRole('button', { name: /Generate candidate link & send invite/i })
    );

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(URLS.scheduleTeams, { join_url: '' });
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Teams calendar invite sent');
    expect(await screen.findByText('https://room/abc')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Regenerate link & resend invite/i })
    ).toBeInTheDocument();
  });

  it('shows "Teams meeting updated" for manual_setup_required status', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValueOnce({
      status: 200,
      data: { teams_status: 'manual_setup_required' },
    });
    renderDetail();
    await screen.findByText(/Asha Rao/);

    await user.click(
      screen.getByRole('button', { name: /Generate candidate link & send invite/i })
    );
    await waitFor(() => {
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Teams meeting updated');
    });
  });

  it('shows info toast when scheduling returns 202 (needs configuration)', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValueOnce({
      status: 202,
      data: { message: 'Configure Graph first', status: 'graph_created' },
    });
    renderDetail();
    await screen.findByText(/Asha Rao/);

    await user.click(
      screen.getByRole('button', { name: /Generate candidate link & send invite/i })
    );
    await waitFor(() => {
      expect(mocks.toastInfo).toHaveBeenCalledWith('Configure Graph first');
    });
  });

  it('shows error toast when teams scheduling fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValueOnce({ response: { data: { error: 'teams down' } } });
    renderDetail();
    await screen.findByText(/Asha Rao/);

    await user.click(
      screen.getByRole('button', { name: /Generate candidate link & send invite/i })
    );
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('teams down');
    });
  });

  it('copies the candidate room link to the clipboard', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValueOnce({
      status: 200,
      data: { teams_status: 'graph_created', interview_room_url: 'https://room/copy' },
    });
    renderDetail();
    await screen.findByText(/Asha Rao/);

    await user.click(
      screen.getByRole('button', { name: /Generate candidate link & send invite/i })
    );
    await screen.findByText('https://room/copy');

    await user.click(screen.getByRole('button', { name: /Copy link/i }));
    expect(writeTextSpy).toHaveBeenCalledWith('https://room/copy');
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Candidate room link copied');
  });
});

describe('SessionDetail - consent', () => {
  it('captures consent using entered notes', async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findByText(/Asha Rao/);

    const notes = screen.getByPlaceholderText(/Consent method/i);
    await user.type(notes, 'verbal');
    await user.click(screen.getByRole('button', { name: /Capture Consent/i }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(URLS.consent, {
        consent_status: 'granted',
        method: 'manual',
        notes: 'verbal',
      });
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Consent captured');
  });

  it('shows error toast when consent capture fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValueOnce(new Error('consent failed'));
    renderDetail();
    await screen.findByText(/Asha Rao/);

    await user.click(screen.getByRole('button', { name: /Capture Consent/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('consent failed');
    });
  });
});

describe('SessionDetail - transcript and scorecard', () => {
  it('uploads a transcript when consent is granted', async () => {
    const user = userEvent.setup();
    mocks.get.mockImplementation(
      makeGetHandler({ session: defaultSession({ consent_status: 'granted' }) })
    );
    renderDetail();
    await screen.findByText(/Asha Rao/);

    const file = new File(['hello transcript'], 'notes.txt', { type: 'text/plain' });
    const input = document.querySelector('input[type="file"]');
    await user.upload(input, file);

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(
        URLS.transcriptUpload,
        expect.any(FormData),
        expect.objectContaining({ headers: { 'Content-Type': 'multipart/form-data' } })
      );
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Transcript uploaded');
  });

  it('does nothing when no file is selected on upload', async () => {
    mocks.get.mockImplementation(
      makeGetHandler({ session: defaultSession({ consent_status: 'granted' }) })
    );
    renderDetail();
    await screen.findByText(/Asha Rao/);
    mocks.post.mockClear();

    const input = document.querySelector('input[type="file"]');
    // Fire change with no files.
    input.dispatchEvent(new Event('change', { bubbles: true }));
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('shows error toast when transcript upload fails', async () => {
    const user = userEvent.setup();
    mocks.get.mockImplementation(
      makeGetHandler({ session: defaultSession({ consent_status: 'granted' }) })
    );
    mocks.post.mockRejectedValueOnce(new Error('upload failed'));
    renderDetail();
    await screen.findByText(/Asha Rao/);

    const file = new File(['x'], 'a.txt', { type: 'text/plain' });
    const input = document.querySelector('input[type="file"]');
    await user.upload(input, file);
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('upload failed');
    });
  });

  it('fetches transcript and reports available success', async () => {
    const user = userEvent.setup();
    mocks.get.mockImplementation(
      makeGetHandler({ session: defaultSession({ consent_status: 'granted' }) })
    );
    mocks.post.mockResolvedValueOnce({ data: { status: 'available' } });
    renderDetail();
    await screen.findByText(/Asha Rao/);

    await user.click(screen.getByRole('button', { name: /Fetch From Teams/i }));
    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(URLS.transcriptFetch, {});
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Transcript fetched');
  });

  it('shows info toast when fetched transcript is not yet available', async () => {
    const user = userEvent.setup();
    mocks.get.mockImplementation(
      makeGetHandler({ session: defaultSession({ consent_status: 'granted' }) })
    );
    mocks.post.mockResolvedValueOnce({ data: { status: 'processing' } });
    renderDetail();
    await screen.findByText(/Asha Rao/);

    await user.click(screen.getByRole('button', { name: /Fetch From Teams/i }));
    await waitFor(() => {
      expect(mocks.toastInfo).toHaveBeenCalledWith('Processing');
    });
  });

  it('shows error toast when transcript fetch fails', async () => {
    const user = userEvent.setup();
    mocks.get.mockImplementation(
      makeGetHandler({ session: defaultSession({ consent_status: 'granted' }) })
    );
    mocks.post.mockRejectedValueOnce(new Error('fetch failed'));
    renderDetail();
    await screen.findByText(/Asha Rao/);

    await user.click(screen.getByRole('button', { name: /Fetch From Teams/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('fetch failed');
    });
  });

  it('generates scorecard and navigates when an id is returned', async () => {
    const user = userEvent.setup();
    mocks.get.mockImplementation(
      makeGetHandler({
        session: defaultSession({
          consent_status: 'granted',
          transcript_status: 'available',
        }),
      })
    );
    mocks.post.mockResolvedValueOnce({ data: { id: 'eval-7' } });
    renderDetail();
    await screen.findByText(/Asha Rao/);

    await user.click(screen.getByRole('button', { name: /Generate Scorecard/i }));
    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(URLS.generateEval);
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Scorecard generated');
    expect(mocks.navigate).toHaveBeenCalledWith('/interview/scorecards/eval-7');
  });

  it('shows error toast when scorecard generation fails', async () => {
    const user = userEvent.setup();
    mocks.get.mockImplementation(
      makeGetHandler({
        session: defaultSession({
          consent_status: 'granted',
          transcript_status: 'available',
        }),
      })
    );
    mocks.post.mockRejectedValueOnce(new Error('scorecard failed'));
    renderDetail();
    await screen.findByText(/Asha Rao/);

    await user.click(screen.getByRole('button', { name: /Generate Scorecard/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('scorecard failed');
    });
  });
});

describe('SessionDetail - live bot panel', () => {
  const enabledBot = {
    data: {
      enabled: true,
      status: 'idle',
      transcript_segments: 4,
      events: [
        {
          id: 'evt-join',
          action: 'join',
          status: 'joined',
          graph_call_id: 'gc-1',
          created_at: '2026-06-17T11:00:00Z',
        },
      ],
    },
  };

  const manifestWithQuestions = {
    data: {
      status: 'ready',
      manifest_path: '/manifests/session-1.json',
      questions: Array.from({ length: 8 }).map((_, i) => ({
        index: i + 1,
        section: 'technical_depth',
        question: `Question ${i + 1}?`,
        followups: ['fa', 'fb', 'fc', 'fd'],
      })),
    },
  };

  it('renders bot status, manifest questions and join event', async () => {
    mocks.get.mockImplementation(
      makeGetHandler({
        session: defaultSession({ consent_status: 'granted' }),
        liveBot: { data: { ...enabledBot.data, status: 'joined' } },
        manifest: manifestWithQuestions,
      })
    );
    renderDetail();
    await screen.findByText(/Asha Rao/);

    expect(screen.getByText('8 questions ready')).toBeInTheDocument();
    // "+N more in the interview script" branch (slice 3) for the prescreen card.
    expect(screen.getByText(/more in the interview script/)).toBeInTheDocument();
    // Legacy panel manifest path badge.
    expect(screen.getByText('/manifests/session-1.json')).toBeInTheDocument();
    // "N more questions in the manifest" branch (slice 6).
    expect(screen.getByText(/more questions in the manifest/)).toBeInTheDocument();
  });

  it('refreshes live bot status', async () => {
    const user = userEvent.setup();
    mocks.get.mockImplementation(
      makeGetHandler({ liveBot: enabledBot, manifest: { data: null } })
    );
    renderDetail();
    await screen.findByText(/Asha Rao/);

    // Expand the legacy details panel.
    await user.click(
      screen.getByText(/Legacy Teams calling-bot/i)
    );

    mocks.get.mockClear();
    mocks.get.mockImplementation((url) => {
      if (url === URLS.botStatus) {
        return Promise.resolve({ data: { ...enabledBot.data, transcript_segments: 9 } });
      }
      return Promise.reject(new Error(`unexpected ${url}`));
    });

    await user.click(screen.getByRole('button', { name: /^Refresh$/i }));
    await waitFor(() => {
      expect(mocks.get).toHaveBeenCalledWith(URLS.botStatus);
    });
  });

  it('shows error toast when refresh live bot fails', async () => {
    const user = userEvent.setup();
    mocks.get.mockImplementation(makeGetHandler({ liveBot: enabledBot }));
    renderDetail();
    await screen.findByText(/Asha Rao/);
    await user.click(screen.getByText(/Legacy Teams calling-bot/i));

    mocks.get.mockImplementation((url) => {
      if (url === URLS.botStatus) return Promise.reject(new Error('status down'));
      return Promise.resolve({ data: null });
    });
    await user.click(screen.getByRole('button', { name: /^Refresh$/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('status down');
    });
  });

  it('loads bot manifest script', async () => {
    const user = userEvent.setup();
    mocks.get.mockImplementation(makeGetHandler({ liveBot: enabledBot }));
    renderDetail();
    await screen.findByText(/Asha Rao/);
    await user.click(screen.getByText(/Legacy Teams calling-bot/i));

    mocks.get.mockImplementation((url) => {
      if (url === URLS.botManifest) return Promise.resolve(manifestWithQuestions);
      return Promise.resolve({ data: null });
    });
    await user.click(screen.getByRole('button', { name: /Load Script/i }));
    await waitFor(() => {
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Live bot script loaded');
    });
  });

  it('shows error toast when loading bot manifest fails', async () => {
    const user = userEvent.setup();
    mocks.get.mockImplementation(makeGetHandler({ liveBot: enabledBot }));
    renderDetail();
    await screen.findByText(/Asha Rao/);
    await user.click(screen.getByText(/Legacy Teams calling-bot/i));

    mocks.get.mockImplementation((url) => {
      if (url === URLS.botManifest) return Promise.reject(new Error('manifest down'));
      return Promise.resolve({ data: null });
    });
    await user.click(screen.getByRole('button', { name: /Load Script/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('manifest down');
    });
  });

  it('validates the live bot successfully and refreshes', async () => {
    const user = userEvent.setup();
    mocks.get.mockImplementation(makeGetHandler({ liveBot: enabledBot }));
    renderDetail();
    await screen.findByText(/Asha Rao/);
    await user.click(screen.getByText(/Legacy Teams calling-bot/i));

    mocks.post.mockResolvedValueOnce({
      data: { status: 'validated', checks: [{ capability: 'audio', status: 'ok', message: 'ok' }] },
    });
    await user.click(screen.getByRole('button', { name: /Validate Bot/i }));
    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(URLS.botValidate, {});
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Live bot validation passed');
  });

  it('handles validation failure with checks payload', async () => {
    const user = userEvent.setup();
    mocks.get.mockImplementation(makeGetHandler({ liveBot: enabledBot }));
    renderDetail();
    await screen.findByText(/Asha Rao/);
    await user.click(screen.getByText(/Legacy Teams calling-bot/i));

    mocks.post.mockRejectedValueOnce({
      response: {
        data: {
          status: 'failed',
          message: 'validation failed',
          checks: [{ capability: 'screen_share', status: 'error', message: 'no perms' }],
        },
      },
    });
    await user.click(screen.getByRole('button', { name: /Validate Bot/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('validation failed');
    });
    expect(await screen.findByText('Screen Share')).toBeInTheDocument();
  });

  it('joins the live bot when enabled and consent granted', async () => {
    const user = userEvent.setup();
    mocks.get.mockImplementation(
      makeGetHandler({
        session: defaultSession({ consent_status: 'granted' }),
        liveBot: { data: { ...enabledBot.data, status: 'idle', events: [] } },
      })
    );
    renderDetail();
    await screen.findByText(/Asha Rao/);
    await user.click(screen.getByText(/Legacy Teams calling-bot/i));

    mocks.post.mockResolvedValueOnce({ data: { status: 'joined' } });
    await user.click(screen.getByRole('button', { name: /Join Bot/i }));
    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(URLS.botJoin, {});
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Live bot joined the Teams meeting');
  });

  it('shows info toast when join returns a non-joined status', async () => {
    const user = userEvent.setup();
    mocks.get.mockImplementation(
      makeGetHandler({
        session: defaultSession({ consent_status: 'granted' }),
        liveBot: { data: { ...enabledBot.data, status: 'idle', events: [] } },
      })
    );
    renderDetail();
    await screen.findByText(/Asha Rao/);
    await user.click(screen.getByText(/Legacy Teams calling-bot/i));

    mocks.post.mockResolvedValueOnce({ data: { status: 'queued' } });
    await user.click(screen.getByRole('button', { name: /Join Bot/i }));
    await waitFor(() => {
      expect(mocks.toastInfo).toHaveBeenCalledWith('Queued');
    });
  });

  it('handles join failure with checks payload', async () => {
    const user = userEvent.setup();
    mocks.get.mockImplementation(
      makeGetHandler({
        session: defaultSession({ consent_status: 'granted' }),
        liveBot: { data: { ...enabledBot.data, status: 'idle', events: [] } },
      })
    );
    renderDetail();
    await screen.findByText(/Asha Rao/);
    await user.click(screen.getByText(/Legacy Teams calling-bot/i));

    mocks.post.mockRejectedValueOnce({
      response: {
        data: {
          status: 'blocked',
          error: 'join blocked',
          checks: [{ capability: 'graph', status: 'error', message: 'token' }],
        },
      },
    });
    await user.click(screen.getByRole('button', { name: /Join Bot/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('join blocked');
    });
  });

  it('leaves the live bot when joined', async () => {
    const user = userEvent.setup();
    mocks.get.mockImplementation(
      makeGetHandler({
        session: defaultSession({ consent_status: 'granted' }),
        liveBot: { data: { ...enabledBot.data, status: 'joined' } },
      })
    );
    renderDetail();
    await screen.findByText(/Asha Rao/);
    await user.click(screen.getByText(/Legacy Teams calling-bot/i));

    mocks.post.mockResolvedValueOnce({ data: { status: 'left' } });
    await user.click(screen.getByRole('button', { name: /Leave Bot/i }));
    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(URLS.botLeave, {});
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Live bot left the meeting');
  });

  it('shows error toast when leaving the bot fails', async () => {
    const user = userEvent.setup();
    mocks.get.mockImplementation(
      makeGetHandler({
        session: defaultSession({ consent_status: 'granted' }),
        liveBot: { data: { ...enabledBot.data, status: 'joined' } },
      })
    );
    renderDetail();
    await screen.findByText(/Asha Rao/);
    await user.click(screen.getByText(/Legacy Teams calling-bot/i));

    mocks.post.mockRejectedValueOnce(new Error('leave failed'));
    await user.click(screen.getByRole('button', { name: /Leave Bot/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('leave failed');
    });
  });

  it('renders empty bot script and event placeholders when nothing loaded', async () => {
    const user = userEvent.setup();
    mocks.get.mockImplementation(makeGetHandler({ liveBot: { data: null }, manifest: { data: null } }));
    renderDetail();
    await screen.findByText(/Asha Rao/);
    await user.click(screen.getByText(/Legacy Teams calling-bot/i));

    expect(
      screen.getByText('No bot script is available for this session yet.')
    ).toBeInTheDocument();
    expect(screen.getByText('No live bot events recorded.')).toBeInTheDocument();
  });
});

describe('SessionDetail - rendering branches', () => {
  it('renders participants, scorecard link, open-teams link and metadata', async () => {
    mocks.get.mockImplementation(
      makeGetHandler({
        session: defaultSession({
          teams_join_url: 'https://teams/open',
          participants: [
            {
              id: 'p1',
              display_name: 'Recruiter Bob',
              email: 'bob@x.com',
              participant_role: 'interviewer',
            },
            { email: 'guest@x.com', participant_role: 'observer' },
          ],
        }),
        evaluations: { data: [{ id: 'eval-10', session_id: SESSION_ID }] },
      })
    );
    renderDetail();
    await screen.findByText(/Asha Rao/);

    expect(screen.getByText('Recruiter Bob')).toBeInTheDocument();
    // Second participant has no display name -> email used both as title and subtitle.
    expect(screen.getAllByText('guest@x.com').length).toBeGreaterThanOrEqual(1);
    // Scorecard link present because evaluations[0] exists.
    expect(screen.getByRole('link', { name: /^Scorecard$/i })).toHaveAttribute(
      'href',
      '/interview/scorecards/eval-10'
    );
    // Open Teams links present (header + meeting card).
    expect(screen.getAllByRole('link', { name: /Open Teams|Open Meeting/i }).length).toBeGreaterThan(
      0
    );
    // Candidate CV + JD text blocks.
    expect(screen.getByText('CV body')).toBeInTheDocument();
    expect(screen.getByText('JD body')).toBeInTheDocument();
  });

  it('renders "Not scheduled" when scheduled_at is missing', async () => {
    mocks.get.mockImplementation(
      makeGetHandler({
        // status in_progress so the "Scheduled" label is unique (status value != "Scheduled").
        session: defaultSession({ scheduled_at: null, status: 'in_progress' }),
      })
    );
    renderDetail();
    await screen.findByText(/Asha Rao/);
    // The "Scheduled" InfoGrid label item wraps both the label and its value.
    const labelEl = screen.getByText('Scheduled');
    const item = labelEl.parentElement;
    expect(within(item).getByText('Not scheduled')).toBeInTheDocument();
  });

  it('updates the Teams join url input and sends it when scheduling', async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findByText(/Asha Rao/);

    const input = screen.getByPlaceholderText(/teams.microsoft.com/i);
    await user.type(input, 'https://teams/typed');
    expect(input).toHaveValue('https://teams/typed');

    mocks.post.mockResolvedValueOnce({ status: 200, data: { status: 'graph_created' } });
    await user.click(screen.getByRole('button', { name: /Schedule \/ Update Teams/i }));
    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(URLS.scheduleTeams, {
        join_url: 'https://teams/typed',
      });
    });
  });

  it('opens the hidden file input when Upload Transcript is clicked', async () => {
    const user = userEvent.setup();
    mocks.get.mockImplementation(
      makeGetHandler({ session: defaultSession({ consent_status: 'granted' }) })
    );
    renderDetail();
    await screen.findByText(/Asha Rao/);

    const fileInput = document.querySelector('input[type="file"]');
    const clickSpy = vi.spyOn(fileInput, 'click').mockImplementation(() => {});
    await user.click(screen.getByRole('button', { name: /Upload Transcript/i }));
    expect(clickSpy).toHaveBeenCalled();
  });

  it('hides lifecycle buttons when status is cancelled', async () => {
    mocks.get.mockImplementation(
      makeGetHandler({ session: defaultSession({ status: 'cancelled' }) })
    );
    renderDetail();
    await screen.findByText(/Asha Rao/);
    expect(screen.queryByRole('button', { name: /Start Session/i })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^Finish Interview$/i })
    ).not.toBeInTheDocument();
  });
});
