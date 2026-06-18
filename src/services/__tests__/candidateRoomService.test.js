import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mocks } = vi.hoisted(() => ({
  mocks: { getBackendBaseUrl: vi.fn(() => 'https://api.test/') },
}));

vi.mock('@/lib/backendUrl', () => ({
  getBackendBaseUrl: (...a) => mocks.getBackendBaseUrl(...a),
}));

vi.mock('@/constants', () => ({
  API_ENDPOINTS: {
    INTERVIEW: {
      SESSION_ROOM_BOOTSTRAP: (id) => `/sessions/${id}/room-bootstrap`,
      SESSION_ROOM_CONSENT: (id) => `/sessions/${id}/room-consent`,
      SESSION_ROOM_TURN: (id) => `/sessions/${id}/turn`,
      SESSION_ROOM_TRANSCRIPT_APPEND: (id) => `/sessions/${id}/transcript-append`,
      SESSION_ROOM_PROCTOR_FRAME: (id) => `/sessions/${id}/proctor-frame`,
      // Intentionally without a leading slash to exercise toUrl's normalization branch.
      SESSION_ROOM_COMPLETE: (id) => `sessions/${id}/complete`,
    },
    VOICE: {
      ROOM_SESSION: '/voice/room-session?mode=live',
      ROOM_SYNTHESIZE: '/voice/room-synthesize',
    },
  },
}));

import { createCandidateRoomClient } from '../candidateRoomService';

const okResponse = (payload) => ({
  ok: true,
  status: 200,
  text: () => Promise.resolve(JSON.stringify(payload)),
});

describe('candidateRoomService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getBackendBaseUrl.mockReturnValue('https://api.test/');
  });

  it('builds voice paths and exposes a header-free fetchImpl', () => {
    const client = createCandidateRoomClient('sess-1', 'tok 123');
    // ROOM_SESSION already contains a query string -> token appended with '&'
    expect(client.voiceSessionPath).toBe('/voice/room-session?mode=live&token=tok%20123');
    // ROOM_SYNTHESIZE has no query string -> token appended with '?'
    expect(client.voiceSynthesizePath).toBe('/voice/room-synthesize?token=tok%20123');

    global.fetch = vi.fn().mockResolvedValue({ ok: true });
    client.fetchImpl('http://x', { method: 'GET' });
    expect(global.fetch).toHaveBeenCalledWith('http://x', { method: 'GET' });
  });

  it('bootstrap POSTs to the bootstrap endpoint with the token body', async () => {
    global.fetch = vi.fn().mockResolvedValue(okResponse({ ready: true }));
    const client = createCandidateRoomClient('sess-1', 'tk');

    const result = await client.bootstrap();

    expect(result).toEqual({ ready: true });
    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toBe('https://api.test/sessions/sess-1/room-bootstrap');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({
      'Content-Type': 'application/json',
      Accept: 'application/json',
    });
    expect(JSON.parse(init.body)).toEqual({ token: 'tk' });
  });

  it('consent sends granted + notes', async () => {
    global.fetch = vi.fn().mockResolvedValue(okResponse({ ok: 1 }));
    const client = createCandidateRoomClient('s2', 'tk');
    await client.consent(true, 'all good');
    expect(JSON.parse(global.fetch.mock.calls[0][1].body)).toEqual({
      token: 'tk',
      granted: true,
      notes: 'all good',
    });
    expect(global.fetch.mock.calls[0][0]).toBe('https://api.test/sessions/s2/room-consent');
  });

  it('turn maps questionIndex to question_index', async () => {
    global.fetch = vi.fn().mockResolvedValue(okResponse({}));
    const client = createCandidateRoomClient('s3', 'tk');
    await client.turn({ utterance: 'hi', history: [{ q: 1 }], questionIndex: 2 });
    expect(JSON.parse(global.fetch.mock.calls[0][1].body)).toEqual({
      token: 'tk',
      utterance: 'hi',
      history: [{ q: 1 }],
      question_index: 2,
    });
  });

  it('appendTranscript maps speakerRole to speaker_role', async () => {
    global.fetch = vi.fn().mockResolvedValue(okResponse({}));
    const client = createCandidateRoomClient('s4', 'tk');
    await client.appendTranscript({ speakerRole: 'candidate', text: 'hello' });
    expect(JSON.parse(global.fetch.mock.calls[0][1].body)).toEqual({
      token: 'tk',
      speaker_role: 'candidate',
      text: 'hello',
    });
  });

  it('proctorFrame sends kind + image', async () => {
    global.fetch = vi.fn().mockResolvedValue(okResponse({}));
    const client = createCandidateRoomClient('s5', 'tk');
    await client.proctorFrame({ kind: 'face', image: 'base64' });
    expect(JSON.parse(global.fetch.mock.calls[0][1].body)).toEqual({
      token: 'tk',
      kind: 'face',
      image: 'base64',
    });
  });

  it('complete POSTs to the complete endpoint', async () => {
    global.fetch = vi.fn().mockResolvedValue(okResponse({ done: true }));
    const client = createCandidateRoomClient('s6', 'tk');
    const result = await client.complete();
    expect(result).toEqual({ done: true });
    expect(global.fetch.mock.calls[0][0]).toBe('https://api.test/sessions/s6/complete');
  });

  it('returns null payload when the response body is empty', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: () => Promise.resolve(''),
    });
    const client = createCandidateRoomClient('s7', 'tk');
    expect(await client.complete()).toBeNull();
  });

  it('wraps non-JSON response text into an error payload field', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: () => Promise.resolve('not json'),
    });
    const client = createCandidateRoomClient('s8', 'tk');
    expect(await client.complete()).toEqual({ error: 'not json' });
  });

  it('throws payload.error when the response is not ok', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      text: () => Promise.resolve(JSON.stringify({ error: 'forbidden' })),
    });
    const client = createCandidateRoomClient('s9', 'tk');
    await expect(client.bootstrap()).rejects.toThrow('forbidden');
  });

  it('throws payload.message when error is absent', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      text: () => Promise.resolve(JSON.stringify({ message: 'server down' })),
    });
    const client = createCandidateRoomClient('s10', 'tk');
    await expect(client.bootstrap()).rejects.toThrow('server down');
  });

  it('throws a status-based fallback error when no message and empty body', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      text: () => Promise.resolve(''),
    });
    const client = createCandidateRoomClient('s11', 'tk');
    await expect(client.bootstrap()).rejects.toThrow('Room request failed (404)');
  });

  it('strips trailing slashes from the backend base url', async () => {
    mocks.getBackendBaseUrl.mockReturnValue('https://api.test///');
    global.fetch = vi.fn().mockResolvedValue(okResponse({}));
    const client = createCandidateRoomClient('s12', 'tk');
    await client.complete();
    expect(global.fetch.mock.calls[0][0]).toBe('https://api.test/sessions/s12/complete');
  });
});
