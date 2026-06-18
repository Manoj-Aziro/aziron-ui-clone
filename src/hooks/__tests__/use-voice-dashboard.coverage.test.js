import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ---------------------------------------------------------------------------
// Mocks for the hook's @/ and relative imports.
// ---------------------------------------------------------------------------

// Slice action creator — return an identifiable payload so we can assert on it.
vi.mock('@/redux/slices/dashboardChatSlice', () => ({
  setConversationVoiceSummary: vi.fn((arg) => ({
    type: 'dashboard/setConversationVoiceSummary',
    payload: arg,
  })),
}));

// use-live-voice — capture the config passed in and expose a deactivate spy plus
// a controllable returned live-state object.
const liveVoiceMock = {
  config: null,
  deactivate: vi.fn(),
  state: {},
};

vi.mock('../use-live-voice', () => ({
  useLiveVoice: vi.fn((config) => {
    liveVoiceMock.config = config;
    return {
      deactivate: liveVoiceMock.deactivate,
      ...liveVoiceMock.state,
    };
  }),
}));

// react-redux — controllable useSelector / useDispatch.
let mockState;
let dispatchMock;

vi.mock('react-redux', () => ({
  useSelector: (selector) => selector(mockState),
  useDispatch: () => dispatchMock,
}));

import { setConversationVoiceSummary } from '@/redux/slices/dashboardChatSlice';

import { useLiveVoice } from '../use-live-voice';
import { useVoiceDashboard } from '../use-voice-dashboard';

const buildState = ({
  activeConversationId = null,
  conversations = {},
} = {}) => ({
  dashboardChat: {
    activeConversationId,
    conversations,
  },
});

const defaultLiveState = {
  isActive: true,
  activate: vi.fn(),
  isListening: true,
  isSpeaking: false,
  transcript: 'final-transcript',
  interimTranscript: 'interim-transcript',
  currentSentence: 'current-sentence',
  error: null,
};

describe('useVoiceDashboard', () => {
  beforeEach(() => {
    dispatchMock = vi.fn((action) => action);
    mockState = buildState();
    liveVoiceMock.config = null;
    liveVoiceMock.deactivate = vi.fn();
    liveVoiceMock.state = { ...defaultLiveState, activate: vi.fn() };
    setConversationVoiceSummary.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('passes a dashboard config to useLiveVoice and maps the returned live state', () => {
    const { result } = renderHook(() => useVoiceDashboard({ conversationId: 'conv-1' }));

    expect(useLiveVoice).toHaveBeenCalled();
    const cfg = liveVoiceMock.config;
    expect(cfg.conversationKind).toBe('dashboard');
    expect(typeof cfg.onAbortCurrentTurn === 'function' || cfg.onAbortCurrentTurn === undefined).toBe(
      true
    );

    // The mapped return object exposes the renamed live-state fields.
    expect(result.current.isVoiceActive).toBe(true);
    expect(result.current.activateVoice).toBe(liveVoiceMock.state.activate);
    expect(result.current.isListening).toBe(true);
    expect(result.current.isSpeaking).toBe(false);
    expect(result.current.transcript).toBe('final-transcript');
    expect(result.current.interimTranscript).toBe('interim-transcript');
    expect(result.current.currentSentence).toBe('current-sentence');
    expect(result.current.error).toBe(null);
    expect(typeof result.current.deactivateVoice).toBe('function');

    // deactivate from live voice must NOT be spread into the returned object.
    expect(result.current).not.toHaveProperty('deactivate');
  });

  it('falls back to activeConversationId when no conversationId prop is given', () => {
    mockState = buildState({
      activeConversationId: 'active-conv',
      conversations: {
        'active-conv': { voiceSummary: 'sum-active', messages: [] },
      },
    });

    renderHook(() => useVoiceDashboard({}));

    expect(liveVoiceMock.config.voiceSummarySource).toBe('sum-active');
  });

  it('prefers the explicit conversationId prop over activeConversationId', () => {
    mockState = buildState({
      activeConversationId: 'active-conv',
      conversations: {
        'active-conv': { voiceSummary: 'sum-active', messages: [] },
        'explicit-conv': { voiceSummary: 'sum-explicit', messages: [] },
      },
    });

    renderHook(() => useVoiceDashboard({ conversationId: 'explicit-conv' }));

    expect(liveVoiceMock.config.voiceSummarySource).toBe('sum-explicit');
  });

  it('returns the idle acknowledgement key and null summary when conversation is missing', () => {
    mockState = buildState({
      activeConversationId: null,
      conversations: {},
    });

    renderHook(() => useVoiceDashboard({ conversationId: 'nope' }));

    expect(liveVoiceMock.config.responseAcknowledgementKey).toBe('idle::');
    expect(liveVoiceMock.config.voiceSummarySource).toBe(null);
  });

  it('derives responseAcknowledgementKey from the last non-user (inbound) message', () => {
    mockState = buildState({
      conversations: {
        'conv-1': {
          voiceSummary: 'summary-text',
          messages: [
            { id: 'm1', role: 'user' },
            { id: 'm2', role: 'assistant' },
            { id: 'm3', role: 'user' },
          ],
        },
      },
    });

    renderHook(() => useVoiceDashboard({ conversationId: 'conv-1' }));

    // Last inbound (non-user) message id is m2.
    expect(liveVoiceMock.config.responseAcknowledgementKey).toBe('summary-text::m2');
    expect(liveVoiceMock.config.voiceSummarySource).toBe('summary-text');
  });

  it('uses an empty inbound id when only user messages exist', () => {
    mockState = buildState({
      conversations: {
        'conv-1': {
          voiceSummary: 'sum',
          messages: [
            { id: 'm1', role: 'user' },
            { id: 'm2', role: 'user' },
          ],
        },
      },
    });

    renderHook(() => useVoiceDashboard({ conversationId: 'conv-1' }));

    expect(liveVoiceMock.config.responseAcknowledgementKey).toBe('sum::');
  });

  it('handles a non-array messages field and missing voiceSummary gracefully', () => {
    mockState = buildState({
      conversations: {
        'conv-1': { messages: 'not-an-array' },
      },
    });

    renderHook(() => useVoiceDashboard({ conversationId: 'conv-1' }));

    // voiceSummary missing -> '' ; no messages -> '' ; joined -> '::'
    expect(liveVoiceMock.config.responseAcknowledgementKey).toBe('::');
    expect(liveVoiceMock.config.voiceSummarySource).toBe(null);
  });

  it('falls back to an empty string id when the inbound message lacks an id', () => {
    mockState = buildState({
      conversations: {
        'conv-1': {
          voiceSummary: 'sum',
          messages: [{ role: 'assistant' }],
        },
      },
    });

    renderHook(() => useVoiceDashboard({ conversationId: 'conv-1' }));

    expect(liveVoiceMock.config.responseAcknowledgementKey).toBe('sum::');
  });

  it('passes onUserTranscript through to useLiveVoice when provided', () => {
    const onUserTranscript = vi.fn();
    const onSend = vi.fn();

    renderHook(() =>
      useVoiceDashboard({ conversationId: 'conv-1', onUserTranscript, onSend })
    );

    expect(liveVoiceMock.config.onUserTranscript).toBe(onUserTranscript);
  });

  it('falls back to onSend for onUserTranscript when onUserTranscript is absent', () => {
    const onSend = vi.fn();

    renderHook(() => useVoiceDashboard({ conversationId: 'conv-1', onSend }));

    expect(liveVoiceMock.config.onUserTranscript).toBe(onSend);
  });

  it('deactivateVoice aborts the current turn, deactivates live voice, and clears the summary', () => {
    const onAbortCurrentTurn = vi.fn();
    mockState = buildState({
      conversations: {
        'conv-1': { voiceSummary: 'sum', messages: [] },
      },
    });

    const { result } = renderHook(() =>
      useVoiceDashboard({ conversationId: 'conv-1', onAbortCurrentTurn })
    );

    act(() => {
      result.current.deactivateVoice();
    });

    expect(onAbortCurrentTurn).toHaveBeenCalledTimes(1);
    expect(liveVoiceMock.deactivate).toHaveBeenCalledTimes(1);
    expect(setConversationVoiceSummary).toHaveBeenCalledWith({
      conversationId: 'conv-1',
      summary: null,
    });
    expect(dispatchMock).toHaveBeenCalledWith({
      type: 'dashboard/setConversationVoiceSummary',
      payload: { conversationId: 'conv-1', summary: null },
    });
  });

  it('deactivateVoice does not dispatch when there is no resolved conversation id', () => {
    mockState = buildState({ activeConversationId: null, conversations: {} });

    const { result } = renderHook(() => useVoiceDashboard({}));

    act(() => {
      result.current.deactivateVoice();
    });

    expect(liveVoiceMock.deactivate).toHaveBeenCalledTimes(1);
    expect(setConversationVoiceSummary).not.toHaveBeenCalled();
    expect(dispatchMock).not.toHaveBeenCalled();
  });

  it('deactivateVoice works without an onAbortCurrentTurn callback', () => {
    mockState = buildState({
      conversations: {
        'conv-1': { voiceSummary: 'sum', messages: [] },
      },
    });

    const { result } = renderHook(() => useVoiceDashboard({ conversationId: 'conv-1' }));

    expect(() => {
      act(() => {
        result.current.deactivateVoice();
      });
    }).not.toThrow();

    expect(liveVoiceMock.deactivate).toHaveBeenCalledTimes(1);
    expect(setConversationVoiceSummary).toHaveBeenCalledTimes(1);
  });
});
