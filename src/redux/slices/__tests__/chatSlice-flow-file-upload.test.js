/**
 * Covers the flow-agent file-upload branch of sendFlowMessage, which uploads
 * via XMLHttpRequest and parses the streamed SSE response into a document
 * preview payload. This is the large uncovered XHR block in flowChatThunk.js.
 */
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

const authFetch = vi.fn();
const getValidAccessToken = vi.fn();

vi.mock('@/lib/apiClient', () => ({
  authFetch: (...a) => authFetch(...a),
  getValidAccessToken: (...a) => getValidAccessToken(...a),
}));
vi.mock('@/lib/backendUrl', () => ({ joinBackendUrl: (p) => `https://api.test${p}` }));

import { sendFlowMessage } from '../../thunks/flowChatThunk';

/** Fake XMLHttpRequest that replays a configured body + status on send(). */
function installFakeXHR({ status = 200, body = '' } = {}) {
  const listeners = {};
  const xhr = {
    open: vi.fn(),
    setRequestHeader: vi.fn(),
    addEventListener: vi.fn((evt, cb) => {
      listeners[evt] = cb;
    }),
    responseText: body,
    status,
    abort: vi.fn(),
    send: vi.fn(() => {
      // Simulate progress then load on the next microtask.
      queueMicrotask(() => {
        listeners.progress?.();
        listeners.load?.();
      });
    }),
  };
  // Must be constructable with `new`: an arrow fn isn't a valid constructor.
  globalThis.XMLHttpRequest = function XMLHttpRequestMock() {
    return xhr;
  };
  return xhr;
}

function makeThunkApi(stateOverride = {}) {
  const dispatched = [];
  return {
    dispatched,
    getState: vi.fn(() => ({
      auth: { token: 'tok' },
      chat: { chat: { conversationId: null, uploadedFiles: [] } },
      ...stateOverride,
    })),
    dispatch: vi.fn((action) => {
      if (action && typeof action === 'object') dispatched.push(action);
      return action;
    }),
  };
}

async function runThunk(thunk, arg, api) {
  const action = await thunk(arg)(api.dispatch, api.getState, undefined);
  if (action?.meta?.rejectedWithValue) return { __rejected: true, payload: action.payload };
  if (action?.error) throw new Error(action.error.message);
  return action.payload;
}

const dataLine = (obj) => `data: ${JSON.stringify(obj)}\n`;

beforeEach(() => {
  authFetch.mockReset();
  getValidAccessToken.mockReset().mockResolvedValue('tok');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('sendFlowMessage — flow agent with file upload (XHR)', () => {
  // Must be a real Blob/File: FormData.append(name, value, filename) throws if
  // value is a plain object, which would short-circuit the upload branch.
  const file = new File(['resume bytes'], 'resume.pdf', { type: 'application/pdf' });

  it('parses resume_json_preview content into a document-processor response', () => {
    const docContent = JSON.stringify({
      metadata: { viewType: 'preview', title: 'Resume', type: 'resume' },
      data: { sections: [] },
    });
    installFakeXHR({
      status: 200,
      body: [
        dataLine({ event: { type: 'resume_json_preview' }, message: { content: docContent } }),
      ].join(''),
    });
    const api = makeThunkApi();
    return runThunk(
      sendFlowMessage,
      { agentId: 'flow-1', message: 'parse', agent: { isFlow: true }, files: [file] },
      api
    ).then((res) => {
      expect(res.response.model).toBe('document-processor');
      const payload = JSON.parse(res.response.content);
      expect(payload.metadata.viewType).toBe('preview');
    });
  });

  it('returns a processing-failed response when the stream yields no document data', () => {
    installFakeXHR({
      status: 200,
      body: dataLine({ type: 'notification', event: { priority: 'low' } }),
    });
    const api = makeThunkApi();
    return runThunk(
      sendFlowMessage,
      { agentId: 'flow-1', message: 'parse', agent: { isFlow: true }, files: [file] },
      api
    ).then((res) => {
      expect(res.response.model).toBe('document-processor-error');
      expect(res.response.content).toContain('Document Processing Failed');
    });
  });

  it('returns an error response when the upload status is non-2xx', () => {
    installFakeXHR({ status: 500, body: '' });
    const api = makeThunkApi();
    return runThunk(
      sendFlowMessage,
      { agentId: 'flow-1', message: 'parse', agent: { isFlow: true }, files: [file] },
      api
    ).then((res) => {
      // Non-2xx in send() rejects the upload promise → network error branch.
      expect(res.response.model).toBe('document-processor-error');
    });
  });
});
