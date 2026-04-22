import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useDispatch, useSelector } from 'react-redux';

import { setConversationVoiceSummary } from '@/redux/slices/dashboardChatSlice';

import { useVoiceDashboard } from '../use-voice-dashboard';

const mockLiveVoice = vi.fn();

vi.mock('react-redux', () => ({
  useDispatch: vi.fn(),
  useSelector: vi.fn(),
}));

vi.mock('@/redux/slices/dashboardChatSlice', () => ({
  setConversationVoiceSummary: vi.fn((payload) => ({
    type: 'dashboard/setConversationVoiceSummary',
    payload,
  })),
}));

vi.mock('../use-live-voice', () => ({
  useLiveVoice: (...args) => mockLiveVoice(...args),
}));

describe('useVoiceDashboard', () => {
  it('maps live voice state and computes acknowledgement key from last inbound message', () => {
    const dispatch = vi.fn();
    vi.mocked(useDispatch).mockReturnValue(dispatch);
    vi.mocked(useSelector).mockImplementation((selector) =>
      selector({
        dashboardChat: {
          activeConversationId: 'conv-1',
          conversations: {
            'conv-1': {
              voiceSummary: 'summary',
              messages: [
                { id: 'm-1', role: 'user' },
                { id: 'm-2', role: 'assistant' },
              ],
            },
          },
        },
      })
    );

    const deactivate = vi.fn();
    mockLiveVoice.mockReturnValue({
      isActive: true,
      activate: vi.fn(),
      deactivate,
      isListening: false,
      isSpeaking: true,
      transcript: 'hello',
      interimTranscript: 'hel',
      currentSentence: 'hello there',
      error: null,
    });

    const onAbortCurrentTurn = vi.fn();
    const { result } = renderHook(() =>
      useVoiceDashboard({
        conversationId: undefined,
        onUserTranscript: undefined,
        onAbortCurrentTurn,
        onSend: vi.fn(),
      })
    );

    expect(mockLiveVoice).toHaveBeenCalledWith(
      expect.objectContaining({
        conversationKind: 'dashboard',
        voiceSummarySource: 'summary',
        responseAcknowledgementKey: 'summary::m-2',
      })
    );
    expect(result.current.isVoiceActive).toBe(true);
    expect(result.current.transcript).toBe('hello');

    act(() => {
      result.current.deactivateVoice();
    });

    expect(onAbortCurrentTurn).toHaveBeenCalled();
    expect(deactivate).toHaveBeenCalled();
    expect(setConversationVoiceSummary).toHaveBeenCalledWith({
      conversationId: 'conv-1',
      summary: null,
    });
    expect(dispatch).toHaveBeenCalledWith({
      type: 'dashboard/setConversationVoiceSummary',
      payload: { conversationId: 'conv-1', summary: null },
    });
  });

  it('returns idle acknowledgement key when conversation is missing', () => {
    vi.mocked(useDispatch).mockReturnValue(vi.fn());
    vi.mocked(useSelector).mockImplementation((selector) =>
      selector({
        dashboardChat: {
          activeConversationId: 'missing',
          conversations: {},
        },
      })
    );
    mockLiveVoice.mockReturnValue({
      isActive: false,
      activate: vi.fn(),
      deactivate: vi.fn(),
      isListening: false,
      isSpeaking: false,
      transcript: '',
      interimTranscript: '',
      currentSentence: '',
      error: null,
    });

    renderHook(() => useVoiceDashboard({ onSend: vi.fn() }));

    expect(mockLiveVoice).toHaveBeenCalledWith(
      expect.objectContaining({ responseAcknowledgementKey: 'idle::' })
    );
  });
});
