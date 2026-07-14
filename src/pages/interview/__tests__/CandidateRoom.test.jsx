import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import CandidateRoom from '../CandidateRoom';

const mocks = vi.hoisted(() => ({
  client: {
    bootstrap: vi.fn(),
    consent: vi.fn(),
    turn: vi.fn(),
    appendTranscript: vi.fn(),
    complete: vi.fn(),
    proctorFrame: vi.fn(),
    voiceSessionPath: '/voice/session',
    voiceSynthesizePath: '/voice/synthesize',
    fetchImpl: vi.fn(),
  },
  createClient: vi.fn(),
  voice: {
    isActive: false,
    isSpeaking: false,
    isListening: false,
    error: null,
    activate: vi.fn(),
    deactivate: vi.fn(),
  },
  onUserTranscript: null,
}));

vi.mock('@/services/candidateRoomService', () => ({
  createCandidateRoomClient: (...args) => mocks.createClient(...args),
}));

vi.mock('@/hooks/use-live-voice', () => ({
  useLiveVoice: (opts) => {
    mocks.onUserTranscript = opts.onUserTranscript;
    return mocks.voice;
  },
}));

function renderRoom(token = 'token-123') {
  const entry = token ? `/interview/room/sess-1?t=${token}` : '/interview/room/sess-1';
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/interview/room/:sessionId" element={<CandidateRoom />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('CandidateRoom', () => {
  beforeEach(() => {
    mocks.client.bootstrap.mockReset().mockResolvedValue({
      consent_status: 'pending',
      requisition_title: 'Go Engineer',
      candidate_name: 'Asha Rao',
      question_count: 5,
    });
    mocks.client.consent.mockReset().mockResolvedValue({});
    mocks.client.turn.mockReset().mockResolvedValue({
      bot_line: 'Tell me about yourself',
      next_question_index: 1,
      done: false,
    });
    mocks.client.appendTranscript.mockReset().mockResolvedValue({});
    mocks.client.complete.mockReset().mockResolvedValue({});
    mocks.client.proctorFrame.mockReset().mockResolvedValue({ flags: [] });
    mocks.createClient.mockReset().mockReturnValue(mocks.client);
    mocks.voice = {
      isActive: false,
      isSpeaking: false,
      isListening: false,
      error: null,
      activate: vi.fn().mockResolvedValue(),
      deactivate: vi.fn(),
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows an error phase when the access token is missing', async () => {
    renderRoom(null);

    await waitFor(() => {
      expect(screen.getAllByText(/missing its access token/i).length).toBeGreaterThan(0);
    });
  });

  it('bootstraps and shows the consent screen', async () => {
    renderRoom();

    expect(await screen.findByText(/Consent to an AI-conducted interview/i)).toBeInTheDocument();
    expect(screen.getByText(/Go Engineer/)).toBeInTheDocument();
    expect(mocks.createClient).toHaveBeenCalledWith('sess-1', 'token-123');
  });

  it('shows an error phase when bootstrap fails', async () => {
    mocks.client.bootstrap.mockRejectedValue(new Error('link expired'));
    renderRoom();

    await waitFor(() => {
      expect(screen.getAllByText('link expired').length).toBeGreaterThan(0);
    });
  });

  it('skips consent and goes straight to permissions when consent already granted', async () => {
    mocks.client.bootstrap.mockResolvedValue({
      consent_status: 'granted',
      question_count: 3,
    });
    renderRoom();

    expect(await screen.findByText(/Enable your camera and screen/i)).toBeInTheDocument();
  });

  it('records consent and advances to permissions', async () => {
    const user = userEvent.setup();
    renderRoom();

    await screen.findByText(/Consent to an AI-conducted interview/i);
    await user.click(screen.getByRole('button', { name: /i consent/i }));

    await waitFor(() => {
      expect(mocks.client.consent).toHaveBeenCalledWith(
        true,
        'candidate accepted in interview room'
      );
    });
    expect(await screen.findByText(/Enable your camera and screen/i)).toBeInTheDocument();
  });

  it('shows an error when media permissions are unsupported', async () => {
    const user = userEvent.setup();
    mocks.client.bootstrap.mockResolvedValue({ consent_status: 'granted', question_count: 2 });
    // No mediaDevices support
    const original = navigator.mediaDevices;
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true });

    renderRoom();
    await screen.findByText(/Enable your camera and screen/i);
    await user.click(screen.getByRole('button', { name: /grant camera/i }));

    expect(await screen.findByText(/does not support screen sharing/i)).toBeInTheDocument();

    Object.defineProperty(navigator, 'mediaDevices', { value: original, configurable: true });
  });

  it('grants media and starts the interview, kicking off the first bot turn', async () => {
    const user = userEvent.setup();
    mocks.client.bootstrap.mockResolvedValue({ consent_status: 'granted', question_count: 4 });

    const track = {
      stop: vi.fn(),
      getSettings: () => ({ displaySurface: 'monitor' }),
      addEventListener: vi.fn(),
    };
    const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: vi.fn().mockResolvedValue(stream),
        getDisplayMedia: vi.fn().mockResolvedValue(stream),
      },
      configurable: true,
    });
    // Voice becomes active so the start effect fires
    mocks.voice.isActive = true;

    renderRoom();
    await screen.findByText(/Enable your camera and screen/i);
    await user.click(screen.getByRole('button', { name: /grant camera/i }));

    await waitFor(() => {
      expect(navigator.mediaDevices.getDisplayMedia).toHaveBeenCalled();
    });

    await user.click(screen.getByRole('button', { name: /start interview/i }));

    await waitFor(() => {
      expect(mocks.voice.activate).toHaveBeenCalled();
    });
    // First bot turn should be requested
    await waitFor(() => {
      expect(mocks.client.turn).toHaveBeenCalled();
    });
    expect(await screen.findByText('Tell me about yourself')).toBeInTheDocument();
  });

  it('routes a candidate transcript through appendTranscript and advance', async () => {
    const user = userEvent.setup();
    mocks.client.bootstrap.mockResolvedValue({ consent_status: 'granted', question_count: 4 });

    const track = {
      stop: vi.fn(),
      getSettings: () => ({ displaySurface: 'monitor' }),
      addEventListener: vi.fn(),
    };
    const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: vi.fn().mockResolvedValue(stream),
        getDisplayMedia: vi.fn().mockResolvedValue(stream),
      },
      configurable: true,
    });
    mocks.voice.isActive = true;

    renderRoom();
    await screen.findByText(/Enable your camera and screen/i);
    await user.click(screen.getByRole('button', { name: /grant camera/i }));
    await user.click(screen.getByRole('button', { name: /start interview/i }));

    await waitFor(() => expect(mocks.onUserTranscript).toBeTruthy());

    // Simulate the candidate speaking
    mocks.onUserTranscript('My background is in Go services');

    await waitFor(() => {
      expect(mocks.client.appendTranscript).toHaveBeenCalledWith(
        expect.objectContaining({ speakerRole: 'candidate' })
      );
    });
    expect(await screen.findByText('My background is in Go services')).toBeInTheDocument();
  });

  it('completes the interview when the conductor signals done', async () => {
    const user = userEvent.setup();
    mocks.client.bootstrap.mockResolvedValue({ consent_status: 'granted', question_count: 1 });
    mocks.client.turn.mockResolvedValue({
      bot_line: 'That is all, thank you',
      next_question_index: 1,
      done: true,
    });

    const track = {
      stop: vi.fn(),
      getSettings: () => ({ displaySurface: 'monitor' }),
      addEventListener: vi.fn(),
    };
    const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: vi.fn().mockResolvedValue(stream),
        getDisplayMedia: vi.fn().mockResolvedValue(stream),
      },
      configurable: true,
    });
    mocks.voice.isActive = true;

    renderRoom();
    await screen.findByText(/Enable your camera and screen/i);
    await user.click(screen.getByRole('button', { name: /grant camera/i }));
    await user.click(screen.getByRole('button', { name: /start interview/i }));

    await waitFor(
      () => {
        expect(mocks.client.complete).toHaveBeenCalled();
      },
      { timeout: 4000 }
    );
    expect(await screen.findByText(/your interview is complete/i)).toBeInTheDocument();
  });

  it('shows an error when recording consent fails', async () => {
    const user = userEvent.setup();
    mocks.client.consent.mockRejectedValue(new Error('consent server down'));
    renderRoom();
    await screen.findByText(/Consent to an AI-conducted interview/i);
    await user.click(screen.getByRole('button', { name: /i consent/i }));
    expect(await screen.findByText('consent server down')).toBeInTheDocument();
  });

  it('surfaces an error when the bot turn fails', async () => {
    const user = userEvent.setup();
    mocks.client.bootstrap.mockResolvedValue({ consent_status: 'granted', question_count: 2 });
    mocks.client.turn.mockRejectedValue(new Error('turn unavailable'));
    const track = {
      stop: vi.fn(),
      getSettings: () => ({ displaySurface: 'monitor' }),
      addEventListener: vi.fn(),
    };
    const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: vi.fn().mockResolvedValue(stream),
        getDisplayMedia: vi.fn().mockResolvedValue(stream),
      },
      configurable: true,
    });
    mocks.voice.isActive = true;

    renderRoom();
    await screen.findByText(/Enable your camera and screen/i);
    await user.click(screen.getByRole('button', { name: /grant camera/i }));
    await user.click(screen.getByRole('button', { name: /start interview/i }));
    expect(await screen.findByText('turn unavailable')).toBeInTheDocument();
  });

  it('rejects sharing a single window instead of the entire screen', async () => {
    const user = userEvent.setup();
    mocks.client.bootstrap.mockResolvedValue({ consent_status: 'granted', question_count: 2 });
    const camTrack = {
      stop: vi.fn(),
      getSettings: () => ({}),
      addEventListener: vi.fn(),
    };
    const camStream = { getTracks: () => [camTrack], getVideoTracks: () => [camTrack] };
    const windowTrack = {
      stop: vi.fn(),
      getSettings: () => ({ displaySurface: 'window' }),
      addEventListener: vi.fn(),
    };
    const windowStream = {
      getTracks: () => [windowTrack],
      getVideoTracks: () => [windowTrack],
    };
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: vi.fn().mockResolvedValue(camStream),
        getDisplayMedia: vi.fn().mockResolvedValue(windowStream),
      },
      configurable: true,
    });

    renderRoom();
    await screen.findByText(/Enable your camera and screen/i);
    await user.click(screen.getByRole('button', { name: /grant camera/i }));
    expect(await screen.findByText(/share your ENTIRE SCREEN/i)).toBeInTheDocument();
    expect(windowTrack.stop).toHaveBeenCalled();
  });

  it('shows an error when getUserMedia rejects', async () => {
    const user = userEvent.setup();
    mocks.client.bootstrap.mockResolvedValue({ consent_status: 'granted', question_count: 2 });
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: vi.fn().mockRejectedValue(new Error('camera blocked')),
        getDisplayMedia: vi.fn(),
      },
      configurable: true,
    });

    renderRoom();
    await screen.findByText(/Enable your camera and screen/i);
    await user.click(screen.getByRole('button', { name: /grant camera/i }));
    expect(await screen.findByText('camera blocked')).toBeInTheDocument();
  });

  it('renders proctor flags and the voice error during the interview', async () => {
    const user = userEvent.setup();
    mocks.client.bootstrap.mockResolvedValue({ consent_status: 'granted', question_count: 4 });
    mocks.client.proctorFrame.mockResolvedValue({ flags: ['multiple_faces'] });
    const track = {
      stop: vi.fn(),
      getSettings: () => ({ displaySurface: 'monitor' }),
      addEventListener: vi.fn(),
    };
    const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: vi.fn().mockResolvedValue(stream),
        getDisplayMedia: vi.fn().mockResolvedValue(stream),
      },
      configurable: true,
    });
    mocks.voice = {
      isActive: true,
      isSpeaking: true,
      isListening: false,
      error: 'mic dropped',
      activate: vi.fn().mockResolvedValue(),
      deactivate: vi.fn(),
    };

    renderRoom();
    await screen.findByText(/Enable your camera and screen/i);
    await user.click(screen.getByRole('button', { name: /grant camera/i }));
    await user.click(screen.getByRole('button', { name: /start interview/i }));

    expect(await screen.findByText('mic dropped')).toBeInTheDocument();
    expect(screen.getByText(/Interviewer is speaking/i)).toBeInTheDocument();
  });

  it('samples proctor frames on the warmup timer', async () => {
    vi.useFakeTimers();
    try {
      mocks.client.bootstrap.mockResolvedValue({ consent_status: 'granted', question_count: 2 });
      mocks.client.proctorFrame.mockResolvedValue({ flags: ['looked_away'] });
      const track = {
        stop: vi.fn(),
        getSettings: () => ({ displaySurface: 'monitor' }),
        addEventListener: vi.fn(),
      };
      const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
      Object.defineProperty(navigator, 'mediaDevices', {
        value: {
          getUserMedia: vi.fn().mockResolvedValue(stream),
          getDisplayMedia: vi.fn().mockResolvedValue(stream),
        },
        configurable: true,
      });
      // Give the video elements real dimensions so captureFrame proceeds.
      Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', {
        configurable: true,
        get: () => 640,
      });
      Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', {
        configurable: true,
        get: () => 480,
      });
      HTMLCanvasElement.prototype.getContext = vi.fn(() => ({ drawImage: vi.fn() }));
      HTMLCanvasElement.prototype.toDataURL = vi.fn(() => 'data:image/jpeg;base64,abc');
      mocks.voice.isActive = true;

      renderRoom();
      // Flush the bootstrap promise so the permissions screen renders. We use
      // fireEvent + manual timer advancement instead of userEvent/findBy* here,
      // because mixing fake timers with userEvent + RTL's polling waitFor
      // deadlocks (the polling timers never get advanced).
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });

      fireEvent.click(screen.getByRole('button', { name: /grant camera/i }));
      // Let getUserMedia / getDisplayMedia resolve.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });

      fireEvent.click(screen.getByRole('button', { name: /start interview/i }));
      // Let the interviewing phase mount and the first turn settle.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });

      // Warmup tick is scheduled at 4000ms.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(4100);
      });

      expect(mocks.client.proctorFrame).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
