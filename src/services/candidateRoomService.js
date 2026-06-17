import { API_ENDPOINTS } from '@/constants';
import { getBackendBaseUrl } from '@/lib/backendUrl';

// The candidate interview room is reached via a no-login public link, so every
// call uses a bare fetch (no Authorization header). aziron-ta endpoints take the
// signed room token in the JSON body; the main-backend voice/vision proxies take
// it in the query string (so the realtime/synthesize fetches stay header-free).

const baseUrl = () => getBackendBaseUrl().replace(/\/+$/, '');
const toUrl = (path) => `${baseUrl()}${path.startsWith('/') ? path : `/${path}`}`;

async function postJson(path, body) {
  const response = await fetch(toUrl(path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body || {}),
  });
  const text = await response.text();
  let payload = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = { error: text };
    }
  }
  if (!response.ok) {
    throw new Error(
      payload?.error || payload?.message || `Room request failed (${response.status})`
    );
  }
  return payload;
}

const withToken = (path, token) =>
  `${path}${path.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}`;

// Build a client bound to one session + room token. Endpoint paths are returned
// (not full URLs) for the voice proxies because useLiveVoice prepends the backend
// base URL itself.
export function createCandidateRoomClient(sessionId, token) {
  const I = API_ENDPOINTS.INTERVIEW;
  return {
    bootstrap: () => postJson(I.SESSION_ROOM_BOOTSTRAP(sessionId), { token }),
    consent: (granted, notes) =>
      postJson(I.SESSION_ROOM_CONSENT(sessionId), { token, granted, notes }),
    turn: ({ utterance, history, questionIndex }) =>
      postJson(I.SESSION_ROOM_TURN(sessionId), {
        token,
        utterance,
        history,
        question_index: questionIndex,
      }),
    appendTranscript: ({ speakerRole, text }) =>
      postJson(I.SESSION_ROOM_TRANSCRIPT_APPEND(sessionId), {
        token,
        speaker_role: speakerRole,
        text,
      }),
    proctorFrame: ({ kind, image }) =>
      postJson(I.SESSION_ROOM_PROCTOR_FRAME(sessionId), { token, kind, image }),
    // LiveKit voice: mint the candidate's participant token. The AI interview
    // agent worker joins the same room and runs the conductor.
    livekitSession: () => postJson(I.SESSION_ROOM_LIVEKIT_SESSION(sessionId), { token }),
    // Client-side proctoring signals: gaze/attention, presence and enforcement
    // pauses (camera/screen dropped). `events` is an array of {type, detail,
    // at_offset_seconds, attention_pct}; `summary` is an optional rolling
    // {attention_pct, glances, warnings, pauses} kept on the session row.
    integrityEvent: ({ kind, events, summary }) =>
      postJson(I.SESSION_ROOM_INTEGRITY_EVENT(sessionId), { token, kind, events, summary }),
    complete: () => postJson(I.SESSION_ROOM_COMPLETE(sessionId), { token }),
    // Paths (token in query) for useLiveVoice endpoint overrides.
    voiceSessionPath: withToken(API_ENDPOINTS.VOICE.ROOM_SESSION, token),
    voiceSynthesizePath: withToken(API_ENDPOINTS.VOICE.ROOM_SYNTHESIZE, token),
    // Plain fetch (no auth header) for the voice overrides.
    fetchImpl: (url, options) => fetch(url, options),
  };
}
