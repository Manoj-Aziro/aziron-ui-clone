import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useDispatch, useSelector } from 'react-redux';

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

import { useVoiceRealtime } from '../use-voice-realtime';

const mockUseLiveVoice = vi.fn();

vi.mock('react-redux', () => ({
  useDispatch: vi.fn(),
  useSelector: vi.fn(),
}));

vi.mock('@/redux/slices/agentChatSlice', () => ({
  setVoiceSummary: vi.fn((payload) => ({ type: 'agent/setVoiceSummary', payload })),
  stopMessage: vi.fn((payload) => ({ type: 'agent/stopMessage', payload })),
}));

vi.mock('@/redux/slices/flowChatSlice', () => ({
  setVoiceSummary: vi.fn((payload) => ({ type: 'flow/setVoiceSummary', payload })),
  stopMessage: vi.fn((payload) => ({ type: 'flow/stopMessage', payload })),
}));

vi.mock('@/redux/thunks/agentMessageThunk', () => ({
  sendAgentMessage: vi.fn((payload) => ({ type: 'agent/send', payload })),
}));

vi.mock('@/redux/thunks/flowChatThunk', () => ({
  sendFlowMessage: vi.fn((payload) => ({ type: 'flow/send', payload })),
}));

vi.mock('../use-live-voice', () => ({
  useLiveVoice: (...args) => mockUseLiveVoice(...args),
}));

describe('useVoiceRealtime', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
  });

  it('buffers transcript chunks, dispatches combined agent message, and clears summary on deactivate', () => {
    const abort = vi.fn();
    const dispatch = vi.fn().mockImplementation(() => ({ abort }));
    vi.mocked(useDispatch).mockReturnValue(dispatch);
    vi.mocked(useSelector).mockImplementation((selector) =>
      selector({
        agentChat: {
          chats: {
            a1: {
              voiceSummary: 'sum',
              messages: [{ id: 'm1', sender: 'agent' }],
            },
          },
        },
        flowChat: { chats: {} },
      })
    );

    const liveDeactivate = vi.fn();
    mockUseLiveVoice.mockReturnValue({
      isActive: true,
      activate: vi.fn(),
      deactivate: liveDeactivate,
      isListening: false,
      isSpeaking: false,
      transcript: '',
      interimTranscript: '',
      currentSentence: '',
      error: null,
    });

    const { result } = renderHook(() => useVoiceRealtime('a1', { id: 'a1', isFlow: false }));
    const args = mockUseLiveVoice.mock.calls[0][0];

    act(() => {
      args.onUserTranscript('hello world');
      args.onUserTranscript('from voice mode');
      vi.advanceTimersByTime(1800);
    });

    expect(sendAgentMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        agentId: 'a1',
        message: 'hello world from voice mode',
        voiceMode: true,
      })
    );

    act(() => {
      args.onAbortCurrentTurn();
    });
    expect(abort).toHaveBeenCalled();
    expect(stopAgentMessage).toHaveBeenCalledWith({ agentId: 'a1' });

    act(() => {
      result.current.deactivate();
    });
    expect(liveDeactivate).toHaveBeenCalled();
    expect(setAgentVoiceSummary).toHaveBeenCalledWith({ agentId: 'a1', summary: null });
  });

  it('uses flow thunk/action variants and auto-closes flow voice session after dispatch', () => {
    const dispatch = vi.fn().mockImplementation(() => ({ abort: vi.fn() }));
    vi.mocked(useDispatch).mockReturnValue(dispatch);
    vi.mocked(useSelector).mockImplementation((selector) =>
      selector({
        agentChat: { chats: {} },
        flowChat: {
          chats: {
            f1: {
              voiceSummary: 'flow-summary',
              messages: [{ id: 'agent-last', sender: 'agent' }],
            },
          },
        },
      })
    );

    const liveDeactivate = vi.fn();
    mockUseLiveVoice.mockReturnValue({
      isActive: true,
      activate: vi.fn(),
      deactivate: liveDeactivate,
      isListening: false,
      isSpeaking: false,
      transcript: '',
      interimTranscript: '',
      currentSentence: '',
      error: null,
    });

    const { result } = renderHook(() => useVoiceRealtime('f1', { id: 'f1', isFlow: true }));
    const args = mockUseLiveVoice.mock.calls[0][0];

    act(() => {
      args.onUserTranscript('one two three four');
      vi.advanceTimersByTime(1800);
    });
    expect(sendFlowMessage).toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(liveDeactivate).toHaveBeenCalled();

    act(() => {
      args.onAbortCurrentTurn();
    });
    expect(stopFlowMessage).toHaveBeenCalledWith({ agentId: 'f1' });

    act(() => {
      args.onUserTranscript('ok');
      vi.advanceTimersByTime(1800);
    });
    expect(sendFlowMessage).toHaveBeenCalledTimes(1);

    act(() => {
      args.onUserTranscript('new flow transcript here');
      vi.advanceTimersByTime(1800);
    });

    act(() => {
      result.current.deactivate();
    });
    expect(setFlowVoiceSummary).toHaveBeenCalledWith({ agentId: 'f1', summary: null });
  });
});
