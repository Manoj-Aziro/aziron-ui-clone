import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import CandidateRoom from '../CandidateRoom';

// ---- hoisted mock state ----------------------------------------------------
const h = vi.hoisted(() => ({
  client: null,
  voice: null,
  onUserTranscript: null,
  useLiveVoiceArgs: null,
}));

// lucide-react icons -> tiny stubs
vi.mock('lucide-react', () => {
  const Icon = (name) => (props) => <span data-icon={name} {...props} />;
  return {
    AlertTriangle: Icon('AlertTriangle'),
    Bot: Icon('Bot'),
    CheckCircle2: Icon('CheckCircle2'),
    Loader2: Icon('Loader2'),
    Mic: Icon('Mic'),
    Monitor: Icon('Monitor'),
    ShieldCheck: Icon('ShieldCheck'),
    Video: Icon('Video'),
  };
});

vi.mock('@/services/candidateRoomService', () => ({
  createCandidateRoomClient: (...args) => {
    // record args for assertion if needed; always return current mock client
    h.client._args = args;
    return h.client;
  },
}));

vi.mock('@/hooks/use-live-voice', () => ({
  useLiveVoice: (args) => {
    h.useLiveVoiceArgs = args;
    h.onUserTranscript = args.onUserTranscript;
    return h.voice;
  },
}));

function makeClient(overrides = {}) {
  return {
    bootstrap: vi.fn().mockResolvedValue({
      consent_status: 'pending',
      requisition_title: 'Senior Engineer',
      candidate_name: 'Jane Doe',
      question_count: 3,
    }),
    consent: vi.fn().mockResolvedValue({}),
    turn: vi.fn().mockResolvedValue({
      bot_line: 'Welcome to the interview.',
      next_question_index: 1,
      done: false,
    }),
    appendTranscript: vi.fn().mockResolvedValue({}),
    proctorFrame: vi.fn().mockResolvedValue({ flags: [] }),
    complete: vi.fn().mockResolvedValue({}),
    voiceSessionPath: '/voice/session?token=abc',
    voiceSynthesizePath: '/voice/synth?token=abc',
    fetchImpl: vi.fn(),
    ...overrides,
  };
}

function makeVoice(overrides = {}) {
  return {
    isActive: false,
    isSpeaking: false,
    isListening: false,
    error: '',
    activate: vi.fn().mockResolvedValue(undefined),
    deactivate: vi.fn(),
    ...overrides,
  };
}

function renderRoom({ token = 'abc', sessionId = 's1' } = {}) {
  const url = token === null ? `/room/${sessionId}` : `/room/${sessionId}?t=${token}`;
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/room/:sessionId" element={<CandidateRoom />} />
      </Routes>
    </MemoryRouter>
  );
}

// canvas mocks so proctor capture path can run
let origGetContext;
let origToDataURL;

beforeEach(() => {
  h.client = makeClient();
  h.voice = makeVoice();
  h.onUserTranscript = null;
  h.useLiveVoiceArgs = null;

  origGetContext = HTMLCanvasElement.prototype.getContext;
  origToDataURL = HTMLCanvasElement.prototype.toDataURL;
  HTMLCanvasElement.prototype.getContext = vi.fn(() => ({ drawImage: vi.fn() }));
  HTMLCanvasElement.prototype.toDataURL = vi.fn(() => 'data:image/jpeg;base64,xxx');

  // media devices defaults
  const camTrack = {
    stop: vi.fn(),
    getSettings: vi.fn(() => ({ displaySurface: 'monitor' })),
    addEventListener: vi.fn(),
  };
  const screenTrack = {
    stop: vi.fn(),
    getSettings: vi.fn(() => ({ displaySurface: 'monitor' })),
    addEventListener: vi.fn(),
  };
  const camStream = { getTracks: vi.fn(() => [camTrack]), getVideoTracks: vi.fn(() => [camTrack]) };
  const screenStream = {
    getTracks: vi.fn(() => [screenTrack]),
    getVideoTracks: vi.fn(() => [screenTrack]),
  };
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: vi.fn().mockResolvedValue(camStream),
      getDisplayMedia: vi.fn().mockResolvedValue(screenStream),
    },
  });
});

afterEach(() => {
  HTMLCanvasElement.prototype.getContext = origGetContext;
  HTMLCanvasElement.prototype.toDataURL = origToDataURL;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('CandidateRoom', () => {
  it('shows error phase when token is missing', async () => {
    renderRoom({ token: null });
    const matches = await screen.findAllByText(
      'This interview link is missing its access token.'
    );
    // appears in both the error banner and the error-phase body
    expect(matches.length).toBeGreaterThanOrEqual(1);
    // header still renders
    expect(screen.getByText('Aziron AI Prescreening Interview')).toBeInTheDocument();
    // error-phase helper text confirms the error phase rendered
    expect(
      screen.getByText('Please contact the recruiter who sent your invitation.')
    ).toBeInTheDocument();
  });

  it('bootstraps into consent phase and renders requisition/candidate info', async () => {
    renderRoom();
    expect(await screen.findByText('Consent to an AI-conducted interview')).toBeInTheDocument();
    expect(screen.getByText(/Senior Engineer/)).toBeInTheDocument();
    expect(screen.getByText(/Jane Doe/)).toBeInTheDocument();
    expect(h.client.bootstrap).toHaveBeenCalled();
  });

  it('bootstraps directly into permissions when consent already granted', async () => {
    h.client = makeClient({
      bootstrap: vi.fn().mockResolvedValue({ consent_status: 'granted', question_count: 2 }),
    });
    renderRoom();
    expect(await screen.findByText('Enable your camera and screen')).toBeInTheDocument();
    // Talent Assurance default subtitle when no requisition_title (subtitle + footer)
    expect(screen.getAllByText(/Talent Assurance/).length).toBeGreaterThanOrEqual(1);
  });

  it('goes to error phase when bootstrap rejects', async () => {
    h.client = makeClient({
      bootstrap: vi.fn().mockRejectedValue(new Error('expired link')),
    });
    renderRoom();
    // error text appears in both the banner and the error-phase body
    const matches = await screen.findAllByText('expired link');
    expect(matches.length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByText('Please contact the recruiter who sent your invitation.')
    ).toBeInTheDocument();
  });

  it('accepting consent records consent and moves to permissions', async () => {
    const user = userEvent.setup();
    renderRoom();
    const btn = await screen.findByRole('button', { name: /I consent/i });
    await user.click(btn);
    await waitFor(() => expect(h.client.consent).toHaveBeenCalledWith(true, expect.any(String)));
    expect(await screen.findByText('Enable your camera and screen')).toBeInTheDocument();
  });

  it('shows an error when consent recording fails', async () => {
    h.client = makeClient({ consent: vi.fn().mockRejectedValue(new Error('consent boom')) });
    const user = userEvent.setup();
    renderRoom();
    const btn = await screen.findByRole('button', { name: /I consent/i });
    await user.click(btn);
    expect(await screen.findByText('consent boom')).toBeInTheDocument();
  });

  it('grants camera + full screen, enabling the Start interview button', async () => {
    h.client = makeClient({
      bootstrap: vi.fn().mockResolvedValue({ consent_status: 'granted', question_count: 2 }),
    });
    const user = userEvent.setup();
    renderRoom();
    await screen.findByText('Enable your camera and screen');

    const startBtn = screen.getByRole('button', { name: /Start interview/i });
    expect(startBtn).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /Grant camera & full screen/i }));

    await waitFor(() => expect(startBtn).toBeEnabled());
    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalled();
    expect(navigator.mediaDevices.getDisplayMedia).toHaveBeenCalled();
    // button label flips to re-grant once both ready
    expect(screen.getByRole('button', { name: /Re-grant access/i })).toBeInTheDocument();
  });

  it('rejects when the shared surface is not the entire screen', async () => {
    const windowTrack = {
      stop: vi.fn(),
      getSettings: vi.fn(() => ({ displaySurface: 'window' })),
      addEventListener: vi.fn(),
    };
    const windowStream = {
      getTracks: vi.fn(() => [windowTrack]),
      getVideoTracks: vi.fn(() => [windowTrack]),
    };
    navigator.mediaDevices.getDisplayMedia = vi.fn().mockResolvedValue(windowStream);

    h.client = makeClient({
      bootstrap: vi.fn().mockResolvedValue({ consent_status: 'granted', question_count: 2 }),
    });
    const user = userEvent.setup();
    renderRoom();
    await screen.findByText('Enable your camera and screen');
    await user.click(screen.getByRole('button', { name: /Grant camera & full screen/i }));

    expect(await screen.findByText(/Please share your ENTIRE SCREEN/)).toBeInTheDocument();
    expect(windowTrack.stop).toHaveBeenCalled();
  });

  it('shows the unsupported-browser error when getDisplayMedia is missing', async () => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn() },
    });
    h.client = makeClient({
      bootstrap: vi.fn().mockResolvedValue({ consent_status: 'granted', question_count: 2 }),
    });
    const user = userEvent.setup();
    renderRoom();
    await screen.findByText('Enable your camera and screen');
    await user.click(screen.getByRole('button', { name: /Grant camera & full screen/i }));

    expect(await screen.findByText(/does not support screen sharing/)).toBeInTheDocument();
  });

  it('surfaces getUserMedia rejection as an error', async () => {
    navigator.mediaDevices.getUserMedia = vi.fn().mockRejectedValue(new Error('cam denied'));
    h.client = makeClient({
      bootstrap: vi.fn().mockResolvedValue({ consent_status: 'granted', question_count: 2 }),
    });
    const user = userEvent.setup();
    renderRoom();
    await screen.findByText('Enable your camera and screen');
    await user.click(screen.getByRole('button', { name: /Grant camera & full screen/i }));

    expect(await screen.findByText('cam denied')).toBeInTheDocument();
  });

  it('starts the interview, fires the opening turn, and renders the bot line', async () => {
    h.client = makeClient({
      bootstrap: vi.fn().mockResolvedValue({ consent_status: 'granted', question_count: 3 }),
    });
    // voice becomes active so the opening-question effect runs
    h.voice = makeVoice({ isActive: true, isListening: true });
    const user = userEvent.setup();
    renderRoom();
    await screen.findByText('Enable your camera and screen');
    await user.click(screen.getByRole('button', { name: /Grant camera & full screen/i }));
    const startBtn = screen.getByRole('button', { name: /Start interview/i });
    await waitFor(() => expect(startBtn).toBeEnabled());
    await user.click(startBtn);

    await waitFor(() => expect(h.voice.activate).toHaveBeenCalled());
    await waitFor(() => expect(h.client.turn).toHaveBeenCalled());
    expect(await screen.findByText('Welcome to the interview.')).toBeInTheDocument();
    // question progress + listening status
    expect(screen.getByText(/Question 1 of 3/)).toBeInTheDocument();
    expect(screen.getByText('Listening…')).toBeInTheDocument();
    // interviewer transcript appended
    await waitFor(() =>
      expect(h.client.appendTranscript).toHaveBeenCalledWith(
        expect.objectContaining({ speakerRole: 'interviewer' })
      )
    );
  });

  it('processes a candidate transcript and advances the conversation', async () => {
    h.client = makeClient({
      bootstrap: vi.fn().mockResolvedValue({ consent_status: 'granted', question_count: 3 }),
      turn: vi
        .fn()
        .mockResolvedValueOnce({ bot_line: 'First question?', next_question_index: 1 })
        .mockResolvedValueOnce({ bot_line: 'Second question?', next_question_index: 2 }),
    });
    h.voice = makeVoice({ isActive: true });
    const user = userEvent.setup();
    renderRoom();
    await screen.findByText('Enable your camera and screen');
    await user.click(screen.getByRole('button', { name: /Grant camera & full screen/i }));
    const startBtn = screen.getByRole('button', { name: /Start interview/i });
    await waitFor(() => expect(startBtn).toBeEnabled());
    await user.click(startBtn);
    await screen.findByText('First question?');

    // simulate the user speaking via the captured callback
    await act(async () => {
      h.onUserTranscript('My name is Jane.');
    });

    expect(await screen.findByText('Second question?')).toBeInTheDocument();
    expect(screen.getByText('My name is Jane.')).toBeInTheDocument();
    await waitFor(() =>
      expect(h.client.appendTranscript).toHaveBeenCalledWith(
        expect.objectContaining({ speakerRole: 'candidate', text: 'My name is Jane.' })
      )
    );
  });

  it('ignores empty / whitespace candidate transcripts', async () => {
    h.client = makeClient({
      bootstrap: vi.fn().mockResolvedValue({ consent_status: 'granted', question_count: 1 }),
    });
    h.voice = makeVoice({ isActive: true });
    const user = userEvent.setup();
    renderRoom();
    await screen.findByText('Enable your camera and screen');
    await user.click(screen.getByRole('button', { name: /Grant camera & full screen/i }));
    const startBtn = screen.getByRole('button', { name: /Start interview/i });
    await waitFor(() => expect(startBtn).toBeEnabled());
    await user.click(startBtn);
    await screen.findByText('Welcome to the interview.');

    const callsBefore = h.client.turn.mock.calls.length;
    await act(async () => {
      h.onUserTranscript('   ');
    });
    expect(h.client.turn.mock.calls.length).toBe(callsBefore);
  });

  it('shows an error when the turn service fails', async () => {
    h.client = makeClient({
      bootstrap: vi.fn().mockResolvedValue({ consent_status: 'granted', question_count: 1 }),
      turn: vi.fn().mockRejectedValue(new Error('service down')),
    });
    h.voice = makeVoice({ isActive: true });
    const user = userEvent.setup();
    renderRoom();
    await screen.findByText('Enable your camera and screen');
    await user.click(screen.getByRole('button', { name: /Grant camera & full screen/i }));
    const startBtn = screen.getByRole('button', { name: /Start interview/i });
    await waitFor(() => expect(startBtn).toBeEnabled());
    await user.click(startBtn);

    expect(await screen.findByText('service down')).toBeInTheDocument();
  });

  it('completes the interview when the closing turn is done', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    h.client = makeClient({
      bootstrap: vi.fn().mockResolvedValue({ consent_status: 'granted', question_count: 1 }),
      turn: vi.fn().mockResolvedValue({ bot_line: 'Thanks, goodbye.', done: true }),
    });
    h.voice = makeVoice({ isActive: true, isSpeaking: false });
    renderRoom();

    await screen.findByText('Enable your camera and screen');
    await user.click(screen.getByRole('button', { name: /Grant camera & full screen/i }));
    const startBtn = screen.getByRole('button', { name: /Start interview/i });
    await waitFor(() => expect(startBtn).toBeEnabled());
    await user.click(startBtn);

    // opening turn resolves with done:true -> pendingComplete; finalize is on a
    // 1500ms timer.
    await screen.findByText('Thanks, goodbye.');
    await act(async () => {
      vi.advanceTimersByTime(1600);
    });

    await waitFor(() => expect(h.client.complete).toHaveBeenCalled());
    expect(h.voice.deactivate).toHaveBeenCalled();
    expect(
      await screen.findByText('Thank you — your interview is complete.')
    ).toBeInTheDocument();
  });

  it('samples webcam + screen frames during the interview and surfaces proctor flags', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    h.client = makeClient({
      bootstrap: vi.fn().mockResolvedValue({ consent_status: 'granted', question_count: 1 }),
      proctorFrame: vi.fn().mockResolvedValue({ flags: ['looking_away', 'multiple_faces'] }),
    });
    h.voice = makeVoice({ isActive: true });
    renderRoom();

    await screen.findByText('Enable your camera and screen');
    await user.click(screen.getByRole('button', { name: /Grant camera & full screen/i }));
    const startBtn = screen.getByRole('button', { name: /Start interview/i });
    await waitFor(() => expect(startBtn).toBeEnabled());
    await user.click(startBtn);
    await screen.findByText('Welcome to the interview.');

    // Give the <video> refs non-zero dimensions so captureFrame proceeds.
    document.querySelectorAll('video').forEach((v) => {
      Object.defineProperty(v, 'videoWidth', { configurable: true, value: 1280 });
      Object.defineProperty(v, 'videoHeight', { configurable: true, value: 720 });
    });

    // warmup timer fires at 4000ms
    await act(async () => {
      vi.advanceTimersByTime(4100);
    });

    await waitFor(() => expect(h.client.proctorFrame).toHaveBeenCalled());
    expect(h.client.proctorFrame).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'webcam', image: expect.any(String) })
    );
    expect(h.client.proctorFrame).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'screen' })
    );

    await waitFor(() => expect(screen.getByText('looking_away')).toBeInTheDocument());
    expect(screen.getByText('multiple_faces')).toBeInTheDocument();
  });

  it('tolerates proctorFrame failures without throwing', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    h.client = makeClient({
      bootstrap: vi.fn().mockResolvedValue({ consent_status: 'granted', question_count: 1 }),
      proctorFrame: vi.fn().mockRejectedValue(new Error('vision down')),
    });
    h.voice = makeVoice({ isActive: true });
    renderRoom();

    await screen.findByText('Enable your camera and screen');
    await user.click(screen.getByRole('button', { name: /Grant camera & full screen/i }));
    const startBtn = screen.getByRole('button', { name: /Start interview/i });
    await waitFor(() => expect(startBtn).toBeEnabled());
    await user.click(startBtn);
    await screen.findByText('Welcome to the interview.');

    document.querySelectorAll('video').forEach((v) => {
      Object.defineProperty(v, 'videoWidth', { configurable: true, value: 800 });
      Object.defineProperty(v, 'videoHeight', { configurable: true, value: 600 });
    });
    await act(async () => {
      vi.advanceTimersByTime(4100);
    });
    await waitFor(() => expect(h.client.proctorFrame).toHaveBeenCalled());
    // proctoring failed but interview still showing (best-effort, no flags)
    expect(screen.queryByText('vision down')).not.toBeInTheDocument();
    expect(screen.getByText('Welcome to the interview.')).toBeInTheDocument();
  });

  it('renders the speaking status when the interviewer is talking', async () => {
    h.client = makeClient({
      bootstrap: vi.fn().mockResolvedValue({ consent_status: 'granted', question_count: 0 }),
    });
    h.voice = makeVoice({ isActive: true, isSpeaking: true, error: 'voice glitch' });
    const user = userEvent.setup();
    renderRoom();
    await screen.findByText('Enable your camera and screen');
    await user.click(screen.getByRole('button', { name: /Grant camera & full screen/i }));
    const startBtn = screen.getByRole('button', { name: /Start interview/i });
    await waitFor(() => expect(startBtn).toBeEnabled());
    await user.click(startBtn);

    expect(await screen.findByText('Interviewer is speaking')).toBeInTheDocument();
    // voice.error rendered
    expect(screen.getByText('voice glitch')).toBeInTheDocument();
    // questionCount 0 -> no "Question X of Y" badge
    expect(screen.queryByText(/Question \d+ of/)).not.toBeInTheDocument();
  });

  it('handles activate() rejection on start without crashing', async () => {
    h.client = makeClient({
      bootstrap: vi.fn().mockResolvedValue({ consent_status: 'granted', question_count: 1 }),
    });
    h.voice = makeVoice({ isActive: false, activate: vi.fn().mockRejectedValue(new Error('x')) });
    const user = userEvent.setup();
    renderRoom();
    await screen.findByText('Enable your camera and screen');
    await user.click(screen.getByRole('button', { name: /Grant camera & full screen/i }));
    const startBtn = screen.getByRole('button', { name: /Start interview/i });
    await waitFor(() => expect(startBtn).toBeEnabled());
    await user.click(startBtn);

    // moved to interviewing phase; "Connecting…" since voice not active/listening
    expect(await screen.findByText('Connecting…')).toBeInTheDocument();
    await waitFor(() => expect(h.voice.activate).toHaveBeenCalled());
  });

  it('deactivates voice and stops media on unmount', async () => {
    h.client = makeClient({
      bootstrap: vi.fn().mockResolvedValue({ consent_status: 'granted', question_count: 1 }),
    });
    h.voice = makeVoice();
    const user = userEvent.setup();
    const { unmount } = renderRoom();
    await screen.findByText('Enable your camera and screen');
    await user.click(screen.getByRole('button', { name: /Grant camera & full screen/i }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Re-grant access/i })).toBeInTheDocument()
    );

    unmount();
    expect(h.voice.deactivate).toHaveBeenCalled();
  });
});
