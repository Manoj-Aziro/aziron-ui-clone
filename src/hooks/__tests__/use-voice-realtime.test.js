import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ---------------------------------------------------------------------------
// Mocks for the hook's @/ imports.
// ---------------------------------------------------------------------------

// Slice action creators — return identifiable payloads so we can assert which
// slice was targeted.
vi.mock('@/redux/slices/agentChatSlice', () => ({
  setVoiceSummary: vi.fn((arg) => ({ type: 'agent/setVoiceSummary', payload: arg })),
  stopMessage: vi.fn((arg) => ({ type: 'agent/stopMessage', payload: arg })),
}));

vi.mock('@/redux/slices/flowChatSlice', () => ({
  setVoiceSummary: vi.fn((arg) => ({ type: 'flow/setVoiceSummary', payload: arg })),
  stopMessage: vi.fn((arg) => ({ type: 'flow/stopMessage', payload: arg })),
}));

// Thunks — return identifiable thunk-action objects.
vi.mock('@/redux/thunks/agentMessageThunk', () => ({
  sendAgentMessage: vi.fn((arg) => ({ type: 'agent/sendMessage', payload: arg })),
}));

vi.mock('@/redux/thunks/flowChatThunk', () => ({
  sendFlowMessage: vi.fn((arg) => ({ type: 'flow/sendMessage', payload: arg })),
}));

// use-live-voice — capture the config the hook passes so we can drive the
// transcript / abort callbacks, and expose a deactivate spy.
const liveVoiceMock = {
  config: null,
  deactivate: vi.fn(),
};

vi.mock('../use-live-voice', () => ({
  useLiveVoice: vi.fn((config) => {
    liveVoiceMock.config = config;
    return {
      deactivate: liveVoiceMock.deactivate,
      isActive: true,
      isSpeaking: false,
      transcript: 'live-state',
    };
  }),
}));

// react-redux — controllable useSelector / useDispatch.
let mockState;
let dispatchMock;
let abortMock;

vi.mock('react-redux', () => ({
  useSelector: (selector) => selector(mockState),
  useDispatch: () => dispatchMock,
}));

import { useVoiceRealtime } from '../use-voice-realtime';
import {
  setVoiceSummary as setAgentVoiceSummary,
  stopMessage as stopAgentMessage,
} from '@/redux/slices/agentChatSlice';
import {
  setVoiceSummary as setFlowVoiceSummary,
  stopMessage as stopFlowMessage,
} from '@/redux/slices/flowChatSlice';
import { sendAgentMessage } from '@/redux/thunks/agentMessageThunk';
import { sendFlowMessage } from '@/redux/thunks/flowChatThunk';
import { useLiveVoice } from '../use-live-voice';

const COMBINE_WINDOW_MS = 1800;

const buildState = ({ agentId = 'agent-1', voiceSummary = null, messages = [], flow = false } = {}) => {
  const chat = { voiceSummary, messages };
  if (flow) {
    return { flowChat: { chats: { [agentId]: chat } }, agentChat: { chats: {} } };
  }
  return { agentChat: { chats: { [agentId]: chat } }, flowChat: { chats: {} } };
};

describe('useVoiceRealtime', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    abortMock = vi.fn();
    // dispatch returns an abortable handle when given a sendMessage thunk.
    dispatchMock = vi.fn((action) => {
      if (action?.type === 'agent/sendMessage' || action?.type === 'flow/sendMessage') {
        return { abort: abortMock };
      }
      return action;
    });
    mockState = buildState();
    liveVoiceMock.config = null;
    liveVoiceMock.deactivate = vi.fn();
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('passes config to useLiveVoice and returns live state plus deactivate', () => {
    const { result } = renderHook(() => useVoiceRealtime('agent-1', { name: 'A' }));

    expect(useLiveVoice).toHaveBeenCalled();
    const cfg = liveVoiceMock.config;
    expect(cfg.conversationKind).toBe('agent');
    expect(typeof cfg.onUserTranscript).toBe('function');
    expect(typeof cfg.onAbortCurrentTurn).toBe('function');

    expect(result.current.isActive).toBe(true);
    expect(result.current.transcript).toBe('live-state');
    expect(typeof result.current.deactivate).toBe('function');
    // deactivate from live voice must NOT be spread into the returned object.
    expect(result.current).not.toHaveProperty('isSpeaking', undefined);
  });

  it('derives voiceSummary and responseAcknowledgementKey from the agent slice', () => {
    mockState = buildState({
      agentId: 'agent-1',
      voiceSummary: 'summary-text',
      messages: [
        { id: 'm1', sender: 'user' },
        { id: 'm2', sender: 'agent' },
        { id: 'm3', sender: 'user' },
      ],
    });
    renderHook(() => useVoiceRealtime('agent-1', { name: 'A' }));

    expect(liveVoiceMock.config.voiceSummarySource).toBe('summary-text');
    // last inbound (agent) message id is m2
    expect(liveVoiceMock.config.responseAcknowledgementKey).toBe('summary-text::m2');
  });

  it('returns idle acknowledgement key when there is no chat state', () => {
    mockState = { agentChat: { chats: {} }, flowChat: { chats: {} } };
    renderHook(() => useVoiceRealtime('missing-agent', { name: 'A' }));

    expect(liveVoiceMock.config.responseAcknowledgementKey).toBe('idle::');
    expect(liveVoiceMock.config.voiceSummarySource).toBe(null);
  });

  it('reads from the flow slice for flow agents', () => {
    mockState = buildState({
      agentId: 'flow-1',
      voiceSummary: 'flow-summary',
      messages: [{ id: 'a1', sender: 'agent' }],
      flow: true,
    });
    renderHook(() => useVoiceRealtime('flow-1', { isFlow: true }));

    expect(liveVoiceMock.config.voiceSummarySource).toBe('flow-summary');
    expect(liveVoiceMock.config.responseAcknowledgementKey).toBe('flow-summary::a1');
  });

  it('dispatches an agent message after the combine window when word count is sufficient', () => {
    renderHook(() => useVoiceRealtime('agent-1', { name: 'A' }));

    act(() => {
      liveVoiceMock.config.onUserTranscript('hello there friend');
    });
    // Nothing dispatched yet (debounce pending)
    expect(sendAgentMessage).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(COMBINE_WINDOW_MS);
    });

    expect(sendAgentMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        agentId: 'agent-1',
        message: 'hello there friend',
        voiceMode: true,
      })
    );
    expect(dispatchMock).toHaveBeenCalledWith({
      type: 'agent/sendMessage',
      payload: expect.objectContaining({ message: 'hello there friend' }),
    });
  });

  it('combines transcripts that arrive within the combine window', () => {
    renderHook(() => useVoiceRealtime('agent-1', { name: 'A' }));

    act(() => {
      liveVoiceMock.config.onUserTranscript('hello there');
    });
    act(() => {
      vi.advanceTimersByTime(500);
      liveVoiceMock.config.onUserTranscript('my friend');
    });
    act(() => {
      vi.advanceTimersByTime(COMBINE_WINDOW_MS);
    });

    expect(sendAgentMessage).toHaveBeenCalledTimes(1);
    expect(sendAgentMessage).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'hello there my friend' })
    );
  });

  it('drops short transcripts below the minimum word count', () => {
    renderHook(() => useVoiceRealtime('agent-1', { name: 'A' }));

    act(() => {
      liveVoiceMock.config.onUserTranscript('Okay');
    });
    act(() => {
      vi.advanceTimersByTime(COMBINE_WINDOW_MS);
    });

    expect(sendAgentMessage).not.toHaveBeenCalled();
    expect(console.log).toHaveBeenCalledWith(
      expect.stringContaining('dropped short transcript')
    );
  });

  it('ignores empty/whitespace transcript and missing agentId', () => {
    const { rerender } = renderHook(({ id }) => useVoiceRealtime(id, { name: 'A' }), {
      initialProps: { id: 'agent-1' },
    });

    act(() => {
      liveVoiceMock.config.onUserTranscript('   ');
    });
    act(() => {
      liveVoiceMock.config.onUserTranscript(null);
    });
    act(() => {
      vi.advanceTimersByTime(COMBINE_WINDOW_MS);
    });
    expect(sendAgentMessage).not.toHaveBeenCalled();

    // No agentId: buffer still appends but flush bails out on !agentId.
    rerender({ id: '' });
    act(() => {
      liveVoiceMock.config.onUserTranscript('this should not send');
    });
    act(() => {
      vi.advanceTimersByTime(COMBINE_WINDOW_MS);
    });
    expect(sendAgentMessage).not.toHaveBeenCalled();
  });

  it('dispatches a flow message and auto-closes the panel for flow agents', () => {
    renderHook(() => useVoiceRealtime('flow-1', { isFlow: true }));

    act(() => {
      liveVoiceMock.config.onUserTranscript('please run the flow now');
    });
    act(() => {
      vi.advanceTimersByTime(COMBINE_WINDOW_MS);
    });

    expect(sendFlowMessage).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'please run the flow now', voiceMode: true })
    );
    expect(sendAgentMessage).not.toHaveBeenCalled();

    // Auto-close timer fires 300ms later and deactivates live voice.
    expect(liveVoiceMock.deactivate).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(liveVoiceMock.deactivate).toHaveBeenCalled();
  });

  it('schedules an auto-close for each flow message sent', () => {
    renderHook(() => useVoiceRealtime('flow-1', { isFlow: true }));

    act(() => {
      liveVoiceMock.config.onUserTranscript('first flow message here');
    });
    act(() => {
      // combine window (1800ms) elapses -> first flush schedules auto-close,
      // then advance the extra 300ms so the auto-close timer fires.
      vi.advanceTimersByTime(COMBINE_WINDOW_MS);
      vi.advanceTimersByTime(300);
    });
    expect(sendFlowMessage).toHaveBeenCalledTimes(1);
    expect(liveVoiceMock.deactivate).toHaveBeenCalledTimes(1);

    // A second message schedules a fresh auto-close.
    act(() => {
      liveVoiceMock.config.onUserTranscript('second flow message here');
    });
    act(() => {
      vi.advanceTimersByTime(COMBINE_WINDOW_MS);
      vi.advanceTimersByTime(300);
    });

    expect(sendFlowMessage).toHaveBeenCalledTimes(2);
    expect(liveVoiceMock.deactivate).toHaveBeenCalledTimes(2);
  });

  it('aborts the current turn, clears buffer, and dispatches stop (agent)', () => {
    renderHook(() => useVoiceRealtime('agent-1', { name: 'A' }));

    // Start a turn so activeThunkRef holds an abortable handle.
    act(() => {
      liveVoiceMock.config.onUserTranscript('a longer transcript here');
    });
    act(() => {
      vi.advanceTimersByTime(COMBINE_WINDOW_MS);
    });
    expect(sendAgentMessage).toHaveBeenCalledTimes(1);

    act(() => {
      liveVoiceMock.config.onAbortCurrentTurn();
    });

    expect(abortMock).toHaveBeenCalled();
    expect(stopAgentMessage).toHaveBeenCalledWith({ agentId: 'agent-1' });
    expect(stopFlowMessage).not.toHaveBeenCalled();
  });

  it('abort clears pending buffered text so nothing is later dispatched', () => {
    renderHook(() => useVoiceRealtime('agent-1', { name: 'A' }));

    act(() => {
      liveVoiceMock.config.onUserTranscript('buffered words pending flush');
    });
    // Abort before the combine window elapses.
    act(() => {
      liveVoiceMock.config.onAbortCurrentTurn();
    });
    act(() => {
      vi.advanceTimersByTime(COMBINE_WINDOW_MS);
    });

    expect(sendAgentMessage).not.toHaveBeenCalled();
    expect(stopAgentMessage).toHaveBeenCalledWith({ agentId: 'agent-1' });
  });

  it('dispatches stop to the flow slice for flow agents on abort', () => {
    renderHook(() => useVoiceRealtime('flow-1', { isFlow: true }));

    act(() => {
      liveVoiceMock.config.onAbortCurrentTurn();
    });

    expect(stopFlowMessage).toHaveBeenCalledWith({ agentId: 'flow-1' });
    expect(stopAgentMessage).not.toHaveBeenCalled();
  });

  it('abort with no agentId does not dispatch a stop action', () => {
    renderHook(() => useVoiceRealtime('', { name: 'A' }));

    act(() => {
      liveVoiceMock.config.onAbortCurrentTurn();
    });

    expect(stopAgentMessage).not.toHaveBeenCalled();
    expect(stopFlowMessage).not.toHaveBeenCalled();
  });

  it('deactivate flushes pending buffer, closes live voice, and clears summary (agent)', () => {
    const { result } = renderHook(() => useVoiceRealtime('agent-1', { name: 'A' }));

    // Buffer some text but do not let the combine timer fire.
    act(() => {
      liveVoiceMock.config.onUserTranscript('final pending message words');
    });

    act(() => {
      result.current.deactivate();
    });

    // Pending buffer was flushed -> message dispatched.
    expect(sendAgentMessage).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'final pending message words' })
    );
    expect(liveVoiceMock.deactivate).toHaveBeenCalled();
    expect(setAgentVoiceSummary).toHaveBeenCalledWith({ agentId: 'agent-1', summary: null });
    expect(setFlowVoiceSummary).not.toHaveBeenCalled();
  });

  it('deactivate clears summary on the flow slice for flow agents', () => {
    const { result } = renderHook(() => useVoiceRealtime('flow-1', { isFlow: true }));

    act(() => {
      result.current.deactivate();
    });

    expect(liveVoiceMock.deactivate).toHaveBeenCalled();
    expect(setFlowVoiceSummary).toHaveBeenCalledWith({ agentId: 'flow-1', summary: null });
    expect(setAgentVoiceSummary).not.toHaveBeenCalled();
  });

  it('deactivate clears a pending auto-close timer (flow) before closing', () => {
    const { result } = renderHook(() => useVoiceRealtime('flow-1', { isFlow: true }));

    // Trigger a flow send which schedules the 300ms auto-close timer.
    act(() => {
      liveVoiceMock.config.onUserTranscript('schedule auto close please');
    });
    act(() => {
      vi.advanceTimersByTime(COMBINE_WINDOW_MS);
    });
    liveVoiceMock.deactivate.mockClear();

    // deactivate should clear the pending auto-close timer and call deactivate once.
    act(() => {
      result.current.deactivate();
    });
    expect(liveVoiceMock.deactivate).toHaveBeenCalledTimes(1);

    // Advancing past the (now-cleared) auto-close window must not call it again.
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(liveVoiceMock.deactivate).toHaveBeenCalledTimes(1);
  });

  it('deactivate with no agentId does not dispatch setVoiceSummary', () => {
    const { result } = renderHook(() => useVoiceRealtime('', { name: 'A' }));

    act(() => {
      result.current.deactivate();
    });

    expect(liveVoiceMock.deactivate).toHaveBeenCalled();
    expect(setAgentVoiceSummary).not.toHaveBeenCalled();
    expect(setFlowVoiceSummary).not.toHaveBeenCalled();
  });

  it('reflects updated agent prop via the agentRef effect', () => {
    const { rerender } = renderHook(({ agent }) => useVoiceRealtime('flow-1', agent), {
      initialProps: { agent: { isFlow: false } },
    });

    // Update agent to a flow agent; the agentRef effect updates the ref used by flushPending.
    rerender({ agent: { isFlow: true } });

    act(() => {
      liveVoiceMock.config.onUserTranscript('now this is a flow message');
    });
    act(() => {
      vi.advanceTimersByTime(COMBINE_WINDOW_MS);
    });

    expect(sendFlowMessage).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'now this is a flow message' })
    );
  });
});
