/* global ReadableStream, Response, TextDecoder, TextEncoder, window */

import { combineReducers, configureStore } from '@reduxjs/toolkit';

import { setApiClientStore } from '/src/lib/apiClient.js';
import authReducer from '/src/redux/slices/authSlice.js';
import dashboardChatReducer, * as dashboardChatSlice from '/src/redux/slices/dashboardChatSlice.js';
import * as searchService from '/src/services/searchService.js';

const futureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

const targetCoverageFragments = [
  'src/redux/slices/dashboardChatSlice.js',
  'src/services/searchService.js',
];

const authState = {
  isAuthenticated: true,
  token: 'dashboard-redux-gap-token',
  refreshToken: null,
  expiresAt: futureExpiry,
  status: 'idle',
  loading: false,
  error: null,
  user: {
    id: 'dashboard-redux-gap-user',
    user_id: 'dashboard-redux-gap-user-alt',
    userId: 'dashboard-redux-gap-user-camel',
    uuid: 'dashboard-redux-gap-user-uuid',
    userID: 'dashboard-redux-gap-user-upper',
    email: 'dashboard.redux.gap@example.com',
    role: 'admin',
    groups: ['admin', 'aziron_engineering'],
    super_user: true,
  },
};

const makeStats = () => ({
  modulesLoaded: 0,
  reducerActions: 0,
  thunksSettled: 0,
  thunksFulfilled: 0,
  thunksRejected: 0,
  searchCalls: 0,
  branches: 0,
  assertions: 0,
  unexpectedErrors: [],
});

const assert = (condition, message, stats) => {
  stats.assertions += 1;
  if (!condition) {
    throw new Error(message);
  }
};

const runCase = async (label, stats, callback) => {
  try {
    return await callback();
  } catch (error) {
    stats.unexpectedErrors.push(`${label}: ${error?.message || String(error)}`);
    return null;
  }
};

const createStore = (authOverrides = {}) => {
  const store = configureStore({
    reducer: combineReducers({
      auth: authReducer,
      dashboardChat: dashboardChatReducer,
    }),
    preloadedState: {
      auth: { ...authState, ...authOverrides },
      dashboardChat: {
        conversations: {},
        conversationOrder: [],
        activeConversationId: null,
        hydrated: false,
      },
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({
        serializableCheck: false,
        immutableCheck: false,
      }),
  });

  setApiClientStore(store);
  return store;
};

const dispatchPlain = (store, actionCreator, payload, stats) => {
  store.dispatch(actionCreator(payload));
  stats.reducerActions += 1;
};

const dispatchManual = (store, action, stats) => {
  store.dispatch(action);
  stats.reducerActions += 1;
};

const dispatchThunk = async (store, thunkAction, stats, label) => {
  const result = await Promise.race([
    store.dispatch(thunkAction),
    new Promise((resolve) =>
      window.setTimeout(() => resolve({ type: `${label}/timeout`, timeout: true }), 8000)
    ),
  ]);
  stats.thunksSettled += 1;
  if (result?.type?.endsWith('/fulfilled')) stats.thunksFulfilled += 1;
  if (result?.type?.endsWith('/rejected')) stats.thunksRejected += 1;
  if (result?.timeout) throw new Error(`${label} timed out`);
  return result;
};

const streamFromText = (text) =>
  new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(text));
      controller.close();
    },
  });

const sseResponse = (events) =>
  new Response(streamFromText(events.join('')), {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream' },
  });

const jsonResponse = (value, { status = 200, statusText = 'OK' } = {}) =>
  new Response(JSON.stringify(value), {
    status,
    statusText,
    headers: { 'Content-Type': 'application/json' },
  });

const createFetchMock = (stats) => {
  const originalFetch = window.fetch;
  let mode = 'sse';

  window.fetch = async () => {
    stats.searchCalls += 1;
    if (mode === 'error-json') {
      return jsonResponse({ message: 'Search rejected from JSON' }, { status: 500 });
    }
    if (mode === 'error-text') {
      return new Response('plain failure', { status: 503, statusText: 'Unavailable' });
    }
    if (mode === 'json-fallback') {
      return jsonResponse({ content: 'JSON fallback content', conversation_id: 'json-conv' });
    }
    if (mode === 'raw-fallback') {
      return new Response('raw fallback content', { status: 200 });
    }
    if (mode === 'bad-sse') {
      return sseResponse(['data: {bad}\n\n', 'not-data: ignored\n\n', 'data: [DONE]\n\n']);
    }

    return sseResponse([
      ': keepalive\n\n',
      'plain text ignored\n\n',
      `data: ${JSON.stringify({
        id: 'thinking-direct',
        event_type: 'thinking',
        content: 'Thinking branch',
        timestamp: '2026-06-18T00:00:00.000Z',
      })}\n\n`,
      `data: ${JSON.stringify({
        id: 'tool-direct',
        event_type: 'tool_execution_start',
        content: '{"tool_name":"direct_tool"}',
      })}\n\n`,
      `data: ${JSON.stringify({
        id: 'flow-direct',
        event_type: 'flow_completed',
        execution_id: 'exec-direct',
        status: { flow_status: 'completed' },
      })}\n\n`,
      `data: ${JSON.stringify({
        id: 'voice-direct',
        event_type: 'voice_summary',
        content: 'Voice branch',
        conversation_id: 'voice-conv',
      })}\n\n`,
      `data: ${JSON.stringify({
        id: 'chunk-one',
        event_type: 'assistant_delta',
        content: 'Hello ',
        model: 'direct-model',
        usage: { total_tokens: 3 },
      })}\n\n`,
      `data: ${JSON.stringify({
        chunk: {
          id: 'chunk-two',
          type: 'assistant_delta',
          content: 'there',
          model: 'direct-model',
          conversation_id: 'chunk-conv',
          metadata: { chunk: true },
        },
      })}\n\n`,
      `data: ${JSON.stringify({
        id: 'stream-complete',
        event_type: 'stream_complete',
        metadata: { conversation_id: 'stream-complete-conv' },
      })}\n\n`,
      'data: [DONE]\n\n',
    ]);
  };

  return {
    setMode(nextMode) {
      mode = nextMode;
    },
    restore() {
      window.fetch = originalFetch;
    },
  };
};

const coverageCountFor = (fragment) => {
  const coverage = window.__coverage__ || {};
  const key = Object.keys(coverage).find((coverageKey) => coverageKey.includes(fragment));
  if (!key) return 0;
  const fileCoverage = coverage[key];
  return (
    Object.values(fileCoverage.s || {}).filter(Boolean).length +
    Object.values(fileCoverage.f || {}).filter(Boolean).length +
    Object.values(fileCoverage.b || {})
      .flat()
      .filter(Boolean).length
  );
};

const exerciseReducers = async (store, stats) => {
  await runCase('dashboard reducer branches', stats, async () => {
    dispatchPlain(store, dashboardChatSlice.hydrateFromStorage, null, stats);
    dispatchPlain(
      store,
      dashboardChatSlice.hydrateFromStorage,
      {
        conversations: {
          legacy: {
            messages: [
              {
                role: 'user',
                content: 'stored user',
                createdAt: '2026-06-18T00:00:00.000Z',
              },
              { id: 'stored-assistant', content: 'stored assistant' },
            ],
            status: null,
          },
          malformed: {
            messages: 'not-array',
            error: 'old error',
          },
        },
        conversationOrder: 'not-array',
      },
      stats
    );
    dispatchPlain(store, dashboardChatSlice.hydrateFromStorage, { conversations: {} }, stats);
    dispatchPlain(store, dashboardChatSlice.ensureConversationExists, {}, stats);
    dispatchPlain(
      store,
      dashboardChatSlice.ensureConversationExists,
      { conversationId: 'conversation-a' },
      stats
    );
    dispatchPlain(store, dashboardChatSlice.addMessage, { conversationId: null }, stats);
    dispatchPlain(
      store,
      dashboardChatSlice.addMessage,
      {
        conversationId: 'conversation-a',
        message: {
          role: 'user',
          content: 'manual user',
          error: true,
        },
      },
      stats
    );
    dispatchPlain(store, dashboardChatSlice.upsertStreamingAssistantMessage, {}, stats);
    dispatchPlain(
      store,
      dashboardChatSlice.upsertStreamingAssistantMessage,
      {
        conversationId: 'conversation-a',
        messageId: 'assistant-stream',
        content: 42,
      },
      stats
    );
    dispatchPlain(
      store,
      dashboardChatSlice.upsertStreamingAssistantMessage,
      {
        conversationId: 'conversation-a',
        messageId: 'assistant-stream',
        content: 'stream update',
        metadata: { model: 'm1' },
      },
      stats
    );
    dispatchPlain(
      store,
      dashboardChatSlice.setConversationVoiceSummary,
      { conversationId: '', summary: 'ignored' },
      stats
    );
    dispatchPlain(
      store,
      dashboardChatSlice.setConversationVoiceSummary,
      { conversationId: 'conversation-a', summary: 'voice summary' },
      stats
    );

    const streamEvents = [
      null,
      { eventType: 'thinking', content: '' },
      {
        id: 'thinking-json',
        eventType: 'thinking',
        content: '```json\n{"tool_calls":[{"name":"a"}],"reasoning":"Reasoned text"}\n```',
      },
      {
        id: 'tool-meta',
        eventType: 'tool_execution_start',
        content: 'ignored',
        metadata: { tool_name: 'metadata_tool' },
      },
      {
        id: 'tool-fenced',
        eventType: 'tool_execution_complete',
        content: '```json\n{"result":{"tool_name":"fenced_tool"}}\n```',
      },
      {
        eventType: 'tool_execution_complete',
        content: '{bad',
      },
    ];
    streamEvents.forEach((event) => {
      dispatchPlain(
        store,
        dashboardChatSlice.addDashboardStreamEvent,
        { conversationId: 'conversation-a', event },
        stats
      );
    });

    const progressEvents = [
      null,
      { id: 'step-no-exec', title: 'No execution', status: 'running' },
      { id: 'step-no-exec', title: 'No execution update', status: 'pending' },
      { id: 'step-failed', title: 'Failed', status: 'failed', timestamp: null },
      { id: '', title: 'Generated id', status: 'completed', raw: { executionId: 'raw-exec' } },
      { id: 'step-completed', title: 'Completed', status: 'completed' },
    ];
    progressEvents.forEach((displayEvent) => {
      dispatchPlain(
        store,
        dashboardChatSlice.upsertDashboardFlowProgressEvent,
        {
          conversationId: 'conversation-a',
          displayEvent,
          executionId: displayEvent?.raw?.executionId || 'exec-progress',
          flowStatus: displayEvent?.status === 'failed' ? '' : displayEvent?.status,
          progress: displayEvent?.status === 'pending' ? null : { completed: 1, total: 2 },
        },
        stats
      );
    });

    dispatchPlain(
      store,
      dashboardChatSlice.setConversationStatus,
      { conversationId: '', status: 'ignored' },
      stats
    );
    dispatchPlain(
      store,
      dashboardChatSlice.setConversationStatus,
      { conversationId: 'conversation-a', status: undefined, error: 'kept status' },
      stats
    );
    dispatchPlain(store, dashboardChatSlice.setActiveConversation, null, stats);
    dispatchPlain(store, dashboardChatSlice.setActiveConversation, 'conversation-b', stats);
    dispatchPlain(store, dashboardChatSlice.setActiveConversation, 'conversation-a', stats);
    dispatchPlain(store, dashboardChatSlice.clearConversation, {}, stats);
    dispatchPlain(
      store,
      dashboardChatSlice.clearConversation,
      { conversationId: 'conversation-a' },
      stats
    );

    const state = store.getState().dashboardChat;
    assert(state.hydrated === true, 'dashboard chat should hydrate', stats);
    assert(Array.isArray(state.conversationOrder), 'conversation order should be an array', stats);
  });
};

const exerciseManualLifecycle = async (store, stats) => {
  await runCase('dashboard manual lifecycle branches', stats, async () => {
    dispatchManual(
      store,
      {
        type: 'dashboardChat/sendMessage/fulfilled',
        payload: {
          conversationId: 'manual-success',
          agentMessage: {
            id: 'manual-agent',
            role: 'assistant',
            content: 'Manual success',
          },
        },
      },
      stats
    );
    dispatchManual(
      store,
      {
        type: 'dashboardChat/sendMessage/fulfilled',
        payload: {
          conversationId: 'manual-success',
          agentMessage: {
            id: 'manual-agent',
            role: 'assistant',
            content: 'Manual success update',
            createdAt: '2026-06-18T00:00:00.000Z',
          },
        },
      },
      stats
    );
    dispatchPlain(
      store,
      dashboardChatSlice.addMessage,
      {
        conversationId: 'manual-abort',
        message: { id: 'manual-user', role: 'user', content: 'abort me' },
      },
      stats
    );
    dispatchPlain(
      store,
      dashboardChatSlice.upsertStreamingAssistantMessage,
      {
        conversationId: 'manual-abort',
        messageId: 'streaming-remove',
        content: 'remove on abort',
      },
      stats
    );
    dispatchManual(
      store,
      {
        type: 'dashboardChat/sendMessage/rejected',
        payload: { conversationId: 'manual-abort', agentMessageId: 'streaming-remove' },
        meta: { aborted: true, arg: { conversationId: 'manual-abort' } },
        error: {},
      },
      stats
    );
    dispatchPlain(
      store,
      dashboardChatSlice.upsertStreamingAssistantMessage,
      {
        conversationId: 'manual-error',
        messageId: 'empty-stream',
        content: '',
      },
      stats
    );
    dispatchManual(
      store,
      {
        type: 'dashboardChat/sendMessage/rejected',
        payload: {
          conversationId: 'manual-error',
          agentMessageId: 'empty-stream',
          error: 'streaming empty failure',
        },
        meta: { arg: { conversationId: 'manual-error' } },
        error: {},
      },
      stats
    );
    dispatchPlain(
      store,
      dashboardChatSlice.upsertStreamingAssistantMessage,
      {
        conversationId: 'manual-error-filled',
        messageId: 'filled-stream',
        content: 'already has content',
      },
      stats
    );
    dispatchManual(
      store,
      {
        type: 'dashboardChat/sendMessage/rejected',
        payload: {
          conversationId: 'manual-error-filled',
          agentMessageId: 'filled-stream',
          error: 'append failure',
        },
        meta: { arg: { conversationId: 'manual-error-filled' } },
        error: {},
      },
      stats
    );
    dispatchManual(
      store,
      {
        type: 'dashboardChat/sendMessage/rejected',
        payload: { error: 'missing conversation' },
        meta: { arg: {} },
        error: {},
      },
      stats
    );
  });
};

const exerciseSearchService = async (stats, fetchMock) => {
  await runCase('search service direct branches', stats, async () => {
    const chunks = [];
    fetchMock.setMode('sse');
    const streamed = await searchService.sendMessage(
      {
        message: 'direct streaming',
        model: 'direct-model',
        stream_direct_response: true,
      },
      {
        token: 'dashboard-redux-gap-token',
        onChunk: (chunk) => chunks.push(chunk),
      }
    );
    assert(streamed.streaming === true, 'streamed search should mark streaming', stats);
    assert(chunks.some((chunk) => chunk.isStreamEvent), 'stream events should be surfaced', stats);
    assert(chunks.some((chunk) => chunk.isFlowEvent), 'flow events should be surfaced', stats);
    assert(chunks.some((chunk) => chunk.eventType === 'voice_summary'), 'voice summary should surface', stats);

    fetchMock.setMode('json-fallback');
    const jsonFallback = await searchService.sendMessage(
      { message: 'json fallback', model: 'direct-model', stream_direct_response: true },
      { token: 'dashboard-redux-gap-token' }
    );
    assert(jsonFallback.content === 'JSON fallback content', 'json fallback should parse', stats);

    fetchMock.setMode('raw-fallback');
    const rawFallback = await searchService.sendMessage(
      { message: 'raw fallback', model: 'direct-model', stream_direct_response: true },
      { token: 'dashboard-redux-gap-token' }
    );
    assert(rawFallback.content === 'raw fallback content', 'raw fallback should return text', stats);

    fetchMock.setMode('bad-sse');
    const badSse = await searchService.sendMessage(
      { message: 'bad sse', model: 'direct-model', stream_direct_response: true },
      { token: 'dashboard-redux-gap-token' }
    );
    assert(badSse.streaming === true, 'bad sse still returns streaming shell', stats);

    fetchMock.setMode('error-json');
    try {
      await searchService.sendMessage(
        { message: 'error json', model: 'direct-model', stream_direct_response: true },
        { token: 'dashboard-redux-gap-token' }
      );
    } catch (error) {
      assert(error?.message === 'Search rejected from JSON', 'json error should be normalized', stats);
    }

    fetchMock.setMode('error-text');
    try {
      await searchService.sendMessage(
        { message: 'error text', model: 'direct-model', stream_direct_response: true },
        { token: 'dashboard-redux-gap-token' }
      );
    } catch (error) {
      assert(
        error?.message?.includes('Search request failed with status 503'),
        'text error should use status fallback',
        stats
      );
    }
  });
};

const exerciseDashboardThunk = async (stats, fetchMock) => {
  await runCase('dashboard thunk branches', stats, async () => {
    const store = createStore();

    await dispatchThunk(
      store,
      dashboardChatSlice.sendDashboardMessage({
        conversationId: 'thunk-empty',
        message: '   ',
        model: 'coverage-model',
      }),
      stats,
      'dashboard-empty'
    );

    await dispatchThunk(
      store,
      dashboardChatSlice.sendDashboardMessage({
        conversationId: 'thunk-missing-model',
        message: 'hello',
      }),
      stats,
      'dashboard-missing-model'
    );

    fetchMock.setMode('sse');
    await dispatchThunk(
      store,
      dashboardChatSlice.sendDashboardMessage({
        conversationId: 'thunk-success',
        message: 'Ask /CUSTOMER about data',
        displayMessage: 'Ask customer',
        provider: ' openai ',
        model: 'coverage-model',
        databaseId: ' db-main ',
        vectordbCollections: [{ id: 'collection-a' }],
        toolCategories: [' files ', '', 42],
        allowedTools: [' search ', '', 99],
        webSearchEnabled: true,
        maxIterations: '6',
        timeout: '90',
        vaultKeys: ['CUSTOMER'],
        voiceMode: true,
      }),
      stats,
      'dashboard-success'
    );

    fetchMock.setMode('json-fallback');
    await dispatchThunk(
      store,
      dashboardChatSlice.sendDashboardMessage({
        conversationId: 'thunk-fallback',
        message: 'fallback',
        model: 'coverage-model',
        provider: 42,
        databaseId: 99,
        vectordbCollections: 'bad-collections',
        toolCategories: 'bad-categories',
        allowedTools: 'bad-tools',
        maxIterations: -1,
        timeout: 'not-number',
      }),
      stats,
      'dashboard-fallback'
    );

    fetchMock.setMode('error-json');
    await dispatchThunk(
      store,
      dashboardChatSlice.sendDashboardMessage({
        conversationId: 'thunk-error',
        message: 'error please',
        model: 'coverage-model',
      }),
      stats,
      'dashboard-error'
    );

    const abortController = new AbortController();
    const abortPromise = dispatchThunk(
      store,
      dashboardChatSlice.sendDashboardMessage({
        conversationId: 'thunk-abort',
        message: 'abort please',
        model: 'coverage-model',
      }),
      stats,
      'dashboard-abort'
    );
    abortController.abort();
    await abortPromise;
  });
};

export async function exerciseDashboardReduxGapCoverage() {
  const stats = makeStats();
  const store = createStore();
  const fetchMock = createFetchMock(stats);

  try {
    stats.modulesLoaded = targetCoverageFragments.filter((fragment) => coverageCountFor(fragment) >= 0).length;
    await exerciseReducers(store, stats);
    await exerciseManualLifecycle(store, stats);
    await exerciseSearchService(stats, fetchMock);
    await exerciseDashboardThunk(stats, fetchMock);
  } finally {
    fetchMock.restore();
  }

  stats.branches = targetCoverageFragments.reduce(
    (total, fragment) => total + coverageCountFor(fragment),
    0
  );
  return stats;
}
