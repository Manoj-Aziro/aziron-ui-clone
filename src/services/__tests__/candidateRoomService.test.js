import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createCandidateRoomClient } from '@/services/candidateRoomService';

// Mock the backend base URL helper so we control the resolved base.
vi.mock('@/lib/backendUrl', () => ({
  getBackendBaseUrl: vi.fn(() => 'http://api.test/'),
}));

import { getBackendBaseUrl } from '@/lib/backendUrl';

const SESSION_ID = 'sess-123';
const TOKEN = 'tok abc/=';

// Build a fetch Response-like object.
const makeResponse = ({ ok = true, status = 200, text = '' } = {}) => ({
  ok,
  status,
  text: vi.fn(() => Promise.resolve(text)),
});

describe('candidateRoomService', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    getBackendBaseUrl.mockReturnValue('http://api.test/');
    global.fetch = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete global.fetch;
  });

  const getClient = () => createCandidateRoomClient(SESSION_ID, TOKEN);

  describe('URL construction', () => {
    it('strips trailing slashes from the backend base URL', async () => {
      getBackendBaseUrl.mockReturnValue('http://api.test///');
      global.fetch.mockResolvedValue(makeResponse({ text: '{}' }));

      await getClient().bootstrap();

      const calledUrl = global.fetch.mock.calls[0][0];
      expect(calledUrl).toBe(
        `http://api.test/api/v1/ta/sessions/${SESSION_ID}/live-bot/room-bootstrap`
      );
      // No doubled slash between host and path.
      expect(calledUrl).not.toContain('///');
    });

    it('builds POST requests with JSON headers and stringified body', async () => {
      global.fetch.mockResolvedValue(makeResponse({ text: '{"ok":true}' }));

      await getClient().bootstrap();

      const [, options] = global.fetch.mock.calls[0];
      expect(options.method).toBe('POST');
      expect(options.headers).toEqual({
        'Content-Type': 'application/json',
        Accept: 'application/json',
      });
      expect(JSON.parse(options.body)).toEqual({ token: TOKEN });
    });
  });

  describe('postJson response handling', () => {
    it('parses and returns a JSON payload on ok', async () => {
      global.fetch.mockResolvedValue(makeResponse({ text: '{"value":42}' }));

      const result = await getClient().bootstrap();

      expect(result).toEqual({ value: 42 });
    });

    it('returns null when the ok response body is empty', async () => {
      global.fetch.mockResolvedValue(makeResponse({ text: '' }));

      const result = await getClient().complete();

      expect(result).toBeNull();
    });

    it('wraps non-JSON text in an { error } payload (catch branch)', async () => {
      // Non-JSON body on an ok response -> payload becomes { error: text }.
      global.fetch.mockResolvedValue(makeResponse({ text: 'not-json' }));

      const result = await getClient().complete();

      expect(result).toEqual({ error: 'not-json' });
    });

    it('throws with payload.error when response is not ok', async () => {
      global.fetch.mockResolvedValue(
        makeResponse({ ok: false, status: 400, text: '{"error":"bad room"}' })
      );

      await expect(getClient().complete()).rejects.toThrow('bad room');
    });

    it('throws with payload.message when error is absent', async () => {
      global.fetch.mockResolvedValue(
        makeResponse({ ok: false, status: 422, text: '{"message":"nope"}' })
      );

      await expect(getClient().complete()).rejects.toThrow('nope');
    });

    it('throws a default status message when payload has no error or message', async () => {
      global.fetch.mockResolvedValue(
        makeResponse({ ok: false, status: 500, text: '{}' })
      );

      await expect(getClient().complete()).rejects.toThrow('Room request failed (500)');
    });

    it('throws a default status message when error body is empty (null payload)', async () => {
      global.fetch.mockResolvedValue(
        makeResponse({ ok: false, status: 503, text: '' })
      );

      await expect(getClient().complete()).rejects.toThrow('Room request failed (503)');
    });

    it('propagates fetch rejections', async () => {
      global.fetch.mockRejectedValue(new Error('network down'));

      await expect(getClient().complete()).rejects.toThrow('network down');
    });
  });

  describe('client methods build correct paths and bodies', () => {
    beforeEach(() => {
      global.fetch.mockResolvedValue(makeResponse({ text: '{}' }));
    });

    const lastCall = () => global.fetch.mock.calls.at(-1);
    const lastUrl = () => lastCall()[0];
    const lastBody = () => JSON.parse(lastCall()[1].body);

    it('bootstrap', async () => {
      await getClient().bootstrap();
      expect(lastUrl()).toBe(
        `http://api.test/api/v1/ta/sessions/${SESSION_ID}/live-bot/room-bootstrap`
      );
      expect(lastBody()).toEqual({ token: TOKEN });
    });

    it('consent', async () => {
      await getClient().consent(true, 'noted');
      expect(lastUrl()).toBe(
        `http://api.test/api/v1/ta/sessions/${SESSION_ID}/live-bot/room-consent`
      );
      expect(lastBody()).toEqual({ token: TOKEN, granted: true, notes: 'noted' });
    });

    it('turn maps questionIndex to question_index', async () => {
      await getClient().turn({
        utterance: 'hello',
        history: [{ role: 'user' }],
        questionIndex: 3,
      });
      expect(lastUrl()).toBe(
        `http://api.test/api/v1/ta/sessions/${SESSION_ID}/live-bot/turn`
      );
      expect(lastBody()).toEqual({
        token: TOKEN,
        utterance: 'hello',
        history: [{ role: 'user' }],
        question_index: 3,
      });
    });

    it('appendTranscript maps speakerRole to speaker_role', async () => {
      await getClient().appendTranscript({ speakerRole: 'candidate', text: 'hi' });
      expect(lastUrl()).toBe(
        `http://api.test/api/v1/ta/sessions/${SESSION_ID}/live-bot/transcript-append`
      );
      expect(lastBody()).toEqual({
        token: TOKEN,
        speaker_role: 'candidate',
        text: 'hi',
      });
    });

    it('proctorFrame', async () => {
      await getClient().proctorFrame({ kind: 'webcam', image: 'data:img' });
      expect(lastUrl()).toBe(
        `http://api.test/api/v1/ta/sessions/${SESSION_ID}/live-bot/proctor-frame`
      );
      expect(lastBody()).toEqual({ token: TOKEN, kind: 'webcam', image: 'data:img' });
    });

    it('complete', async () => {
      await getClient().complete();
      expect(lastUrl()).toBe(
        `http://api.test/api/v1/ta/sessions/${SESSION_ID}/live-bot/complete`
      );
      expect(lastBody()).toEqual({ token: TOKEN });
    });
  });

  describe('voice paths and fetchImpl', () => {
    it('appends an encoded token with ? when the path has no query string', () => {
      const client = getClient();
      expect(client.voiceSessionPath).toBe(
        `/api/v1/voice/room/session?token=${encodeURIComponent(TOKEN)}`
      );
    });

    it('appends an encoded token with ? for the synthesize path', () => {
      const client = getClient();
      expect(client.voiceSynthesizePath).toBe(
        `/api/v1/voice/room/synthesize?token=${encodeURIComponent(TOKEN)}`
      );
    });

    it('fetchImpl delegates to global fetch with url and options', async () => {
      const resp = makeResponse({ text: '{}' });
      global.fetch.mockResolvedValue(resp);

      const opts = { method: 'GET' };
      const result = await getClient().fetchImpl('http://api.test/x', opts);

      expect(global.fetch).toHaveBeenCalledWith('http://api.test/x', opts);
      expect(result).toBe(resp);
    });
  });
});
