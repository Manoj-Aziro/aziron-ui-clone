import { render, screen, waitFor, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

import Sessions from '../Sessions';
import { API_ENDPOINTS } from '@/constants';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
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

const applications = [
  { id: 'app1', candidate_id: 'cand1', requisition_id: 'req1', status: 'shortlisted' },
  { id: 'app2', candidate_id: 'cand2', requisition_id: 'req2', status: 'applied' },
  { id: 'app3', candidate_id: 'cand3', requisition_id: 'req1', status: 'applied' },
];
const candidates = [
  { id: 'cand1', name: 'Alice Smith' },
  { id: 'cand2', name: 'Bob Jones' },
  { id: 'cand3', name: 'Carol White' },
];
const requisitions = [
  { id: 'req1', title: 'Senior Engineer' },
  { id: 'req2', title: 'Designer' },
];
const plans = [{ id: 'plan1', title: 'Default Plan' }];

const baseSessions = [
  {
    id: 's-sched',
    application_id: 'app1',
    interview_type: 'system_design',
    scheduled_at: '2026-07-01T10:00:00.000Z',
    status: 'scheduled',
    consent_status: 'pending',
    transcript_status: 'missing',
    teams_join_url: 'https://teams.example/sched',
  },
  {
    id: 's-prog',
    application_id: 'app2',
    interview_type: 'technical',
    scheduled_at: '2026-07-02T11:00:00.000Z',
    status: 'in_progress',
    consent_status: 'granted',
    transcript_status: 'available',
  },
  {
    id: 's-done',
    application_id: 'unknown-app',
    interview_type: 'hr',
    scheduled_at: null,
    status: 'completed',
    consent_status: 'granted',
    transcript_status: 'available',
    scorecard_status: 'pending',
  },
  {
    id: 's-cancelled',
    application_id: 'app3',
    interview_type: 'behavioral',
    scheduled_at: '2026-07-03T09:00:00.000Z',
    status: 'cancelled',
    consent_status: 'revoked',
    transcript_status: 'purged',
  },
];

function mockLoad({ sessions = baseSessions, meta = {} } = {}) {
  mocks.get.mockImplementation((url) => {
    if (url === API_ENDPOINTS.INTERVIEW.SESSIONS) {
      return Promise.resolve({
        data: { data: sessions, total: meta.total ?? sessions.length, page: meta.page ?? 1, limit: meta.limit ?? 25 },
      });
    }
    if (url === API_ENDPOINTS.INTERVIEW.APPLICATIONS) {
      return Promise.resolve({ data: { data: applications } });
    }
    if (url === API_ENDPOINTS.INTERVIEW.CANDIDATES) {
      return Promise.resolve({ data: candidates });
    }
    if (url === API_ENDPOINTS.INTERVIEW.REQUISITIONS) {
      return Promise.resolve({ data: { data: requisitions } });
    }
    if (url === API_ENDPOINTS.INTERVIEW.PLANS) {
      return Promise.resolve({ data: { data: plans } });
    }
    return Promise.reject(new Error(`unexpected GET ${url}`));
  });
}

function renderSessions() {
  return render(
    <MemoryRouter>
      <Sessions />
    </MemoryRouter>
  );
}

function rowOf(name) {
  return screen.getByText(name).closest('tr');
}

let openSpy;
let promptSpy;

beforeEach(() => {
  vi.clearAllMocks();
  mockLoad();
  openSpy = vi.spyOn(window, 'open').mockReturnValue({});
  promptSpy = vi.spyOn(window, 'prompt').mockReturnValue('');
});

afterEach(() => {
  openSpy.mockRestore();
  promptSpy.mockRestore();
});

describe('Sessions page', () => {
  it('loads and renders sessions with mapped candidate/requisition and status branches', async () => {
    renderSessions();

    expect((await screen.findAllByRole('link', { name: 'Alice Smith' }))[0]).toBeInTheDocument();
    expect(screen.getByText('Bob Jones')).toBeInTheDocument();
    expect(screen.getAllByText('Senior Engineer').length).toBeGreaterThan(0);
    // unknown application maps to em-dash for candidate & requisition
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
    // humanized interview type
    expect(screen.getByText('system design')).toBeInTheDocument();
    // status pill humanized (scoped to the in_progress row)
    expect(within(rowOf('Bob Jones')).getByText('in progress')).toBeInTheDocument();
    // consent default fallback shows pending text
    expect(screen.getAllByText('pending').length).toBeGreaterThan(0);
  });

  it('shows empty state when no sessions returned', async () => {
    mockLoad({ sessions: [] });
    renderSessions();
    expect(await screen.findByText('No sessions found.')).toBeInTheDocument();
  });

  it('shows error toast when initial load fails', async () => {
    mocks.get.mockRejectedValue({ response: { data: { message: 'boom' } } });
    renderSessions();
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('boom'));
  });

  it('reloads when typing in search and changing filters', async () => {
    const user = userEvent.setup();
    renderSessions();
    await screen.findByText('Alice Smith');

    mocks.get.mockClear();
    await user.type(screen.getByPlaceholderText(/Search candidate/i), 'alice');
    await waitFor(() =>
      expect(mocks.get).toHaveBeenCalledWith(
        API_ENDPOINTS.INTERVIEW.SESSIONS,
        expect.objectContaining({ params: expect.objectContaining({ q: 'alice' }) })
      )
    );

    // status filter
    mocks.get.mockClear();
    await user.selectOptions(screen.getByDisplayValue('All statuses'), 'completed');
    await waitFor(() =>
      expect(mocks.get).toHaveBeenCalledWith(
        API_ENDPOINTS.INTERVIEW.SESSIONS,
        expect.objectContaining({ params: expect.objectContaining({ status: 'completed' }) })
      )
    );
  });

  it('changes sort by and sort direction selects', async () => {
    const user = userEvent.setup();
    renderSessions();
    await screen.findByText('Alice Smith');

    mocks.get.mockClear();
    await user.selectOptions(screen.getByDisplayValue('Scheduled'), 'created_at');
    await waitFor(() =>
      expect(mocks.get).toHaveBeenCalledWith(
        API_ENDPOINTS.INTERVIEW.SESSIONS,
        expect.objectContaining({ params: expect.objectContaining({ sort_by: 'created_at' }) })
      )
    );

    mocks.get.mockClear();
    await user.selectOptions(screen.getByDisplayValue('Desc'), 'asc');
    await waitFor(() =>
      expect(mocks.get).toHaveBeenCalledWith(
        API_ENDPOINTS.INTERVIEW.SESSIONS,
        expect.objectContaining({ params: expect.objectContaining({ sort_dir: 'asc' }) })
      )
    );
  });

  it('starts a scheduled session and opens Teams meeting from stored url', async () => {
    const user = userEvent.setup();
    mocks.put.mockResolvedValue({ data: {} });
    renderSessions();
    await screen.findByText('Alice Smith');

    const startBtn = screen.getByRole('button', { name: /Start/i });
    await user.click(startBtn);

    await waitFor(() =>
      expect(mocks.put).toHaveBeenCalledWith(API_ENDPOINTS.INTERVIEW.SESSION_START('s-sched'))
    );
    expect(openSpy).toHaveBeenCalledWith(
      'https://teams.example/sched',
      '_blank',
      'noopener,noreferrer'
    );
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Session started and Teams opened')
    );
  });

  it('starts a session with no stored url and falls back to response join url', async () => {
    const user = userEvent.setup();
    mockLoad({
      sessions: [
        {
          id: 's-nourl',
          application_id: 'app1',
          interview_type: 'technical',
          scheduled_at: '2026-07-01T10:00:00.000Z',
          status: 'scheduled',
          consent_status: 'pending',
          transcript_status: 'missing',
        },
      ],
    });
    mocks.put.mockResolvedValue({ data: { join_url: 'https://teams.example/from-res' } });
    renderSessions();
    await screen.findByText('Alice Smith');

    await user.click(screen.getByRole('button', { name: /Start/i }));

    await waitFor(() =>
      expect(openSpy).toHaveBeenCalledWith(
        'https://teams.example/from-res',
        '_blank',
        'noopener,noreferrer'
      )
    );
  });

  it('starts a session with no url anywhere and shows info toast', async () => {
    const user = userEvent.setup();
    mockLoad({
      sessions: [
        {
          id: 's-nourl',
          application_id: 'app1',
          interview_type: 'technical',
          scheduled_at: '2026-07-01T10:00:00.000Z',
          status: 'scheduled',
          consent_status: 'pending',
          transcript_status: 'missing',
        },
      ],
    });
    mocks.put.mockResolvedValue({ data: {} });
    renderSessions();
    await screen.findByText('Alice Smith');

    await user.click(screen.getByRole('button', { name: /Start/i }));
    await waitFor(() =>
      expect(mocks.toastInfo).toHaveBeenCalledWith(
        'Session started. No Teams join URL is stored yet.'
      )
    );
  });

  it('shows error toast when start session fails', async () => {
    const user = userEvent.setup();
    mocks.put.mockRejectedValue(new Error('start failed'));
    renderSessions();
    await screen.findByText('Alice Smith');

    await user.click(screen.getByRole('button', { name: /Start/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('start failed'));
  });

  it('schedules teams with a graph_created status', async () => {
    const user = userEvent.setup();
    promptSpy.mockReturnValue('https://teams.example/manual');
    mocks.post.mockResolvedValue({ status: 200, data: { teams_status: 'graph_created' } });
    renderSessions();
    await screen.findByText('Alice Smith');

    await user.click(screen.getAllByRole('button', { name: /Teams/i })[0]);
    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith(
        API_ENDPOINTS.INTERVIEW.SESSION_SCHEDULE_TEAMS('s-sched'),
        { join_url: 'https://teams.example/manual' }
      )
    );
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Teams calendar invite sent')
    );
  });

  it('schedules teams with manual_setup_required status', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ status: 200, data: { status: 'manual_setup_required' } });
    renderSessions();
    await screen.findByText('Alice Smith');

    await user.click(screen.getAllByRole('button', { name: /Teams/i })[0]);
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Teams details updated')
    );
  });

  it('schedules teams returning 202 shows info toast', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ status: 202, data: { message: 'needs config' } });
    renderSessions();
    await screen.findByText('Alice Smith');

    await user.click(screen.getAllByRole('button', { name: /Teams/i })[0]);
    await waitFor(() => expect(mocks.toastInfo).toHaveBeenCalledWith('needs config'));
  });

  it('shows error toast when schedule teams fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue({ response: { data: { error: 'teams err' } } });
    renderSessions();
    await screen.findByText('Alice Smith');

    await user.click(screen.getAllByRole('button', { name: /Teams/i })[0]);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('teams err'));
  });

  it('captures consent successfully', async () => {
    const user = userEvent.setup();
    promptSpy.mockReturnValue('verbal consent');
    mocks.post.mockResolvedValue({ data: {} });
    renderSessions();
    await screen.findByText('Alice Smith');

    // first consent button belongs to scheduled session (consent pending -> enabled)
    const consentBtns = screen.getAllByRole('button', { name: /Consent/i });
    await user.click(consentBtns[0]);
    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith(API_ENDPOINTS.INTERVIEW.SESSION_CONSENT('s-sched'), {
        consent_status: 'granted',
        method: 'manual',
        notes: 'verbal consent',
      })
    );
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('Consent captured'));
  });

  it('shows error toast when capture consent fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue({ message: 'consent err' });
    renderSessions();
    await screen.findByText('Alice Smith');

    await user.click(screen.getAllByRole('button', { name: /Consent/i })[0]);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('consent err'));
  });

  it('uploads a transcript via the hidden file input', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: {} });
    const { container } = renderSessions();
    await screen.findByText('Alice Smith');

    // Transcript button enabled only for granted consent -> in_progress session
    const transcriptBtns = screen.getAllByRole('button', { name: /Transcript/i });
    const enabled = transcriptBtns.find((b) => !b.disabled);
    await user.click(enabled);

    const fileInput = container.querySelector('input[type="file"]');
    const file = new File(['hello transcript'], 'notes.txt', { type: 'text/plain' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith(
        API_ENDPOINTS.INTERVIEW.SESSION_TRANSCRIPT_UPLOAD('s-prog'),
        expect.any(FormData),
        expect.objectContaining({ headers: { 'Content-Type': 'multipart/form-data' } })
      )
    );
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('Transcript uploaded'));
  });

  it('does nothing on transcript upload with no file selected', async () => {
    const { container } = renderSessions();
    await screen.findByText('Alice Smith');
    mocks.post.mockClear();

    const fileInput = container.querySelector('input[type="file"]');
    fireEvent.change(fileInput, { target: { files: [] } });
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('shows error toast when transcript upload fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue(new Error('upload err'));
    const { container } = renderSessions();
    await screen.findByText('Alice Smith');

    const transcriptBtns = screen.getAllByRole('button', { name: /Transcript/i });
    const enabled = transcriptBtns.find((b) => !b.disabled);
    await user.click(enabled);

    const fileInput = container.querySelector('input[type="file"]');
    const file = new File(['x'], 'notes.txt', { type: 'text/plain' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('upload err'));
  });

  it('generates a scorecard successfully', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: {} });
    renderSessions();
    await screen.findByText('Alice Smith');

    const scorecardBtns = screen.getAllByRole('button', { name: /Scorecard/i });
    const enabled = scorecardBtns.find((b) => !b.disabled);
    await user.click(enabled);
    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith(
        API_ENDPOINTS.INTERVIEW.SESSION_GENERATE_EVALUATION('s-prog')
      )
    );
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('Scorecard generated'));
  });

  it('shows error toast when scorecard generation fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue(new Error('no transcript'));
    renderSessions();
    await screen.findByText('Alice Smith');

    const scorecardBtns = screen.getAllByRole('button', { name: /Scorecard/i });
    const enabled = scorecardBtns.find((b) => !b.disabled);
    await user.click(enabled);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('no transcript'));
  });

  it('completes interview for in_progress session and shows scorecard ready', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: { status: 'scorecard_ready' } });
    renderSessions();
    await screen.findByText('Bob Jones');

    await user.click(within(rowOf('Bob Jones')).getByRole('button', { name: /Finish/i }));
    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith(
        API_ENDPOINTS.INTERVIEW.SESSION_COMPLETE_INTERVIEW('s-prog'),
        {}
      )
    );
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Interview completed and scorecard ready')
    );
  });

  it('completes interview returning a non-ready status shows info message', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: { status: 'processing' } });
    renderSessions();
    await screen.findByText('Bob Jones');

    await user.click(within(rowOf('Bob Jones')).getByRole('button', { name: /Finish/i }));
    await waitFor(() => expect(mocks.toastInfo).toHaveBeenCalledWith('processing'));
  });

  it('completes interview shows explicit message when provided', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: { message: 'still working' } });
    // completed-but-not-ready session also exposes a Finish button
    mockLoad({
      sessions: [
        {
          id: 's-done2',
          application_id: 'app1',
          interview_type: 'hr',
          scheduled_at: '2026-07-01T10:00:00.000Z',
          status: 'completed',
          consent_status: 'granted',
          transcript_status: 'available',
          scorecard_status: 'pending',
        },
      ],
    });
    renderSessions();
    await screen.findByText('Alice Smith');

    await user.click(screen.getByRole('button', { name: /Finish/i }));
    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith(
        API_ENDPOINTS.INTERVIEW.SESSION_COMPLETE_INTERVIEW('s-done2'),
        {}
      )
    );
    await waitFor(() => expect(mocks.toastInfo).toHaveBeenCalledWith('still working'));
  });

  it('shows error toast when complete interview fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue(new Error('complete err'));
    renderSessions();
    await screen.findByText('Bob Jones');

    await user.click(within(rowOf('Bob Jones')).getByRole('button', { name: /Finish/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('complete err'));
  });

  it('cancels a session via the generic action handler', async () => {
    const user = userEvent.setup();
    mocks.put.mockResolvedValue({ data: {} });
    renderSessions();
    await screen.findByText('Alice Smith');

    await user.click(screen.getAllByRole('button', { name: /Cancel/i })[0]);
    await waitFor(() =>
      expect(mocks.put).toHaveBeenCalledWith(API_ENDPOINTS.INTERVIEW.SESSION_CANCEL('s-sched'))
    );
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('Session cancelled'));
  });

  it('shows error toast when cancel action fails', async () => {
    const user = userEvent.setup();
    mocks.put.mockRejectedValue(new Error('cancel err'));
    renderSessions();
    await screen.findByText('Alice Smith');

    await user.click(screen.getAllByRole('button', { name: /Cancel/i })[0]);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('cancel err'));
  });

  it('opens schedule dialog, validates, and submits the session form', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: {} });
    renderSessions();
    await screen.findByText('Alice Smith');

    await user.click(screen.getByRole('button', { name: /Schedule Session/i }));
    expect(await screen.findByText('Schedule Interview Session')).toBeInTheDocument();

    // Schedule button is disabled until required fields set
    const scheduleSubmit = screen.getByRole('button', { name: /^Schedule$/i });
    expect(scheduleSubmit).toBeDisabled();

    // Pick application by selecting in the application select
    await user.selectOptions(
      screen.getByText('Select application...').closest('select'),
      'app1'
    );

    // set scheduled_at
    const dt = document.querySelector('input[type="datetime-local"]');
    fireEvent.change(dt, { target: { value: '2026-07-10T09:30' } });

    // change interview type and plan and other fields to exercise the setters
    await user.selectOptions(screen.getByDisplayValue('technical'), 'behavioral');
    await user.selectOptions(screen.getByDisplayValue('None'), 'plan1');
    fireEvent.change(document.querySelector('input[type="number"]'), { target: { value: '45' } });
    await user.type(screen.getByPlaceholderText('recruiter@example.com'), 'rec@x.com');
    await user.type(
      screen.getByPlaceholderText(/panelist1@example.com/i),
      'p1@x.com'
    );
    await user.type(screen.getByPlaceholderText('observer@example.com'), 'o1@x.com');
    await user.type(screen.getByPlaceholderText('Optional notes...'), 'some notes');

    const submit = screen.getByRole('button', { name: /^Schedule$/i });
    await waitFor(() => expect(submit).not.toBeDisabled());
    await user.click(submit);

    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith(
        API_ENDPOINTS.INTERVIEW.SESSIONS,
        expect.objectContaining({
          application_id: 'app1',
          interview_type: 'behavioral',
          plan_id: 'plan1',
          duration_minutes: 45,
          organizer_email: 'rec@x.com',
        })
      )
    );
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('Session scheduled'));
  });

  it('shows error toast when saving a session fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue(new Error('save err'));
    renderSessions();
    await screen.findByText('Alice Smith');

    await user.click(screen.getByRole('button', { name: /Schedule Session/i }));
    await screen.findByText('Schedule Interview Session');

    await user.selectOptions(
      screen.getByText('Select application...').closest('select'),
      'app1'
    );
    const dt = document.querySelector('input[type="datetime-local"]');
    fireEvent.change(dt, { target: { value: '2026-07-10T09:30' } });

    const submit = screen.getByRole('button', { name: /^Schedule$/i });
    await waitFor(() => expect(submit).not.toBeDisabled());
    await user.click(submit);

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('save err'));
  });

  it('cancels the schedule dialog via the form Cancel button', async () => {
    const user = userEvent.setup();
    renderSessions();
    await screen.findByText('Alice Smith');

    await user.click(screen.getByRole('button', { name: /Schedule Session/i }));
    await screen.findByText('Schedule Interview Session');

    const cancelBtn = within(
      screen.getByText('Schedule Interview Session').closest('[role="dialog"]') || document.body
    ).getByRole('button', { name: /^Cancel$/i });
    await user.click(cancelBtn);

    await waitFor(() =>
      expect(screen.queryByText('Schedule Interview Session')).not.toBeInTheDocument()
    );
  });

  it('paginates via the pagination footer', async () => {
    const user = userEvent.setup();
    mockLoad({ sessions: baseSessions, meta: { total: 60, page: 1, limit: 25 } });
    renderSessions();
    await screen.findByText('Alice Smith');

    mocks.get.mockClear();
    await user.click(screen.getByRole('button', { name: /Next/i }));
    await waitFor(() =>
      expect(mocks.get).toHaveBeenCalledWith(
        API_ENDPOINTS.INTERVIEW.SESSIONS,
        expect.objectContaining({ params: expect.objectContaining({ page: 2 }) })
      )
    );
  });
});
