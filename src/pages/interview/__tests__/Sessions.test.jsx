import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Sessions from '../Sessions';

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

const candidates = [{ id: 'cand-1', name: 'Asha Rao' }];
const requisitions = [{ id: 'req-1', title: 'Go Engineer', status: 'open', department: 'Plat' }];
const applications = [
  { id: 'app-1', candidate_id: 'cand-1', requisition_id: 'req-1', status: 'ready_for_interview' },
];
const plans = [{ id: 'plan-1', title: 'Plan One', application_id: 'app-1' }];

const sessions = [
  {
    id: 'sess-1',
    application_id: 'app-1',
    interview_type: 'technical',
    scheduled_at: '2026-06-10T08:30:00Z',
    status: 'scheduled',
    consent_status: 'pending',
    transcript_status: 'missing',
  },
  {
    id: 'sess-2',
    application_id: 'app-1',
    interview_type: 'behavioral',
    scheduled_at: null,
    status: 'in_progress',
    consent_status: 'granted',
    transcript_status: 'available',
  },
  {
    id: 'sess-3',
    application_id: 'app-1',
    interview_type: 'hr',
    scheduled_at: '2026-06-12T09:00:00Z',
    status: 'completed',
    consent_status: 'granted',
    transcript_status: 'available',
    scorecard_status: 'pending',
  },
];

function mockLoad(sessRows = sessions) {
  mocks.get.mockImplementation((url) => {
    switch (url) {
      case '/api/v1/ta/sessions':
        return Promise.resolve({
          data: { data: sessRows, total: sessRows.length, page: 1, limit: 25 },
        });
      case '/api/v1/ta/applications':
        return Promise.resolve({ data: { data: applications } });
      case '/api/v1/ta/candidates':
        return Promise.resolve({ data: { data: candidates } });
      case '/api/v1/ta/requisitions':
        return Promise.resolve({ data: { data: requisitions } });
      case '/api/v1/ta/plans':
        return Promise.resolve({ data: { data: plans } });
      default:
        return Promise.reject(new Error(`unexpected GET ${url}`));
    }
  });
}

function renderSessions() {
  return render(
    <MemoryRouter>
      <Sessions />
    </MemoryRouter>
  );
}

describe('Sessions', () => {
  beforeEach(() => {
    mocks.get.mockReset();
    mocks.post.mockReset();
    mocks.put.mockReset();
    mocks.toastError.mockReset();
    mocks.toastSuccess.mockReset();
    mocks.toastInfo.mockReset();
    mockLoad();
    vi.spyOn(window, 'open').mockReturnValue({});
    vi.spyOn(window, 'prompt').mockReturnValue('');
  });

  it('renders sessions with resolved candidate/role and statuses', async () => {
    renderSessions();

    expect(await screen.findByText('Interview Sessions')).toBeInTheDocument();
    expect(screen.getAllByText('Asha Rao').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Go Engineer').length).toBeGreaterThan(0);
  });

  it('shows the empty state when there are no sessions', async () => {
    mockLoad([]);
    renderSessions();

    expect(await screen.findByText('No sessions found.')).toBeInTheDocument();
  });

  it('surfaces a load error toast', async () => {
    mocks.get.mockRejectedValue(new Error('load failed'));
    renderSessions();

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('load failed');
    });
  });

  it('starts a scheduled session', async () => {
    const user = userEvent.setup();
    mocks.put.mockResolvedValue({ data: { teams_join_url: 'https://teams/join' } });
    renderSessions();

    await screen.findByText('Interview Sessions');
    const row = screen.getAllByRole('row').find((r) => within(r).queryByRole('button', { name: /start/i }));
    await user.click(within(row).getByRole('button', { name: /start/i }));

    await waitFor(() => {
      expect(mocks.put).toHaveBeenCalledWith('/api/v1/ta/sessions/sess-1/start');
    });
  });

  it('captures consent for a pending session', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: {} });
    renderSessions();

    await screen.findByText('Interview Sessions');
    // sess-1 is the only one with consent pending (button enabled)
    const consentButtons = screen.getAllByRole('button', { name: /consent/i });
    const enabled = consentButtons.find((b) => !b.disabled);
    await user.click(enabled);

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(
        '/api/v1/ta/sessions/sess-1/consent',
        expect.objectContaining({ consent_status: 'granted' })
      );
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Consent captured');
  });

  it('schedules Teams details with a manual join URL', async () => {
    const user = userEvent.setup();
    window.prompt.mockReturnValue('https://teams/manual');
    mocks.post.mockResolvedValue({ status: 200, data: { teams_status: 'manual_setup_required' } });
    renderSessions();

    await screen.findByText('Interview Sessions');
    const teamsButtons = screen.getAllByRole('button', { name: /teams/i });
    await user.click(teamsButtons[0]);

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/ta/sessions/sess-1/schedule-teams', {
        join_url: 'https://teams/manual',
      });
    });
  });

  it('completes an in-progress interview', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: { status: 'scorecard_ready' } });
    renderSessions();

    await screen.findByText('Interview Sessions');
    const finishButtons = screen.getAllByRole('button', { name: /finish/i });
    await user.click(finishButtons[0]);

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(
        '/api/v1/ta/sessions/sess-2/complete-interview',
        {}
      );
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Interview completed and scorecard ready');
  });

  it('generates a scorecard for an eligible session', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: {} });
    renderSessions();

    await screen.findByText('Interview Sessions');
    const scorecardButtons = screen.getAllByRole('button', { name: /scorecard/i });
    const enabled = scorecardButtons.find((b) => !b.disabled);
    await user.click(enabled);

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(
        expect.stringMatching(/\/evaluations\/generate$/)
      );
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Scorecard generated');
  });

  it('cancels a scheduled or in-progress session', async () => {
    const user = userEvent.setup();
    mocks.put.mockResolvedValue({ data: {} });
    renderSessions();

    await screen.findByText('Interview Sessions');
    const cancelButtons = screen.getAllByRole('button', { name: /cancel/i });
    await user.click(cancelButtons[0]);

    await waitFor(() => {
      expect(mocks.put).toHaveBeenCalledWith(expect.stringMatching(/\/cancel$/));
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Session cancelled');
  });

  it('schedules a new session from the dialog', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: {} });
    renderSessions();

    await screen.findByText('Interview Sessions');
    await user.click(screen.getByRole('button', { name: /schedule session/i }));

    const dialog = await screen.findByRole('dialog');
    const appSelect = within(dialog).getAllByRole('combobox')[0];
    await user.selectOptions(appSelect, 'app-1');
    const dateInput = dialog.querySelector('input[type="datetime-local"]');
    await user.type(dateInput, '2026-07-01T10:00');
    await user.click(within(dialog).getByRole('button', { name: /^schedule$/i }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(
        '/api/v1/ta/sessions',
        expect.objectContaining({ application_id: 'app-1' })
      );
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Session scheduled');
  });

  it('uploads a transcript for a consented session', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: {} });
    const { container } = renderSessions();

    await screen.findByText('Interview Sessions');
    // Trigger the hidden file input by clicking a Transcript button (enabled when consent granted)
    const transcriptButtons = screen.getAllByRole('button', { name: /transcript/i });
    const enabled = transcriptButtons.find((b) => !b.disabled);
    await user.click(enabled);

    const fileInput = container.querySelector('input[type="file"]');
    const file = new File(['hello'], 'transcript.txt', { type: 'text/plain' });
    await user.upload(fileInput, file);

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(
        expect.stringMatching(/\/transcript-upload$/),
        expect.any(FormData),
        expect.objectContaining({ headers: expect.any(Object) })
      );
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Transcript uploaded');
  });

  it('starts a session and informs when no Teams URL is stored', async () => {
    const user = userEvent.setup();
    window.open.mockReturnValue(null);
    mockLoad([
      {
        id: 'sess-noteams',
        application_id: 'app-1',
        interview_type: 'technical',
        scheduled_at: '2026-06-10T08:30:00Z',
        status: 'scheduled',
        consent_status: 'pending',
        transcript_status: 'missing',
      },
    ]);
    mocks.put.mockResolvedValue({ data: {} });
    renderSessions();

    await screen.findByText('Interview Sessions');
    await user.click(screen.getByRole('button', { name: /start/i }));

    await waitFor(() => {
      expect(mocks.toastInfo).toHaveBeenCalledWith(
        'Session started. No Teams join URL is stored yet.'
      );
    });
  });

  it('shows an error when scheduling a new session fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue(new Error('schedule failed'));
    renderSessions();

    await screen.findByText('Interview Sessions');
    await user.click(screen.getByRole('button', { name: /schedule session/i }));

    const dialog = await screen.findByRole('dialog');
    const appSelect = within(dialog).getAllByRole('combobox')[0];
    await user.selectOptions(appSelect, 'app-1');
    const dateInput = dialog.querySelector('input[type="datetime-local"]');
    await user.type(dateInput, '2026-07-01T10:00');
    await user.click(within(dialog).getByRole('button', { name: /^schedule$/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('schedule failed');
    });
  });
});
