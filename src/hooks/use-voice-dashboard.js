import { useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { setConversationVoiceSummary } from '@/redux/slices/dashboardChatSlice';

import { useLiveVoice } from './use-live-voice';

export function useVoiceDashboard({
  conversationId,
  onUserTranscript,
  onAbortCurrentTurn,
  onSend,
}) {
  const dispatch = useDispatch();
  const activeConversationId = useSelector(
    (state) => state.dashboardChat?.activeConversationId ?? null
  );
  const resolvedConversationId = conversationId ?? activeConversationId;
  const voiceSummary = useSelector(
    (state) => state.dashboardChat?.conversations?.[resolvedConversationId]?.voiceSummary ?? null
  );

  const liveVoice = useLiveVoice({
    conversationKind: 'dashboard',
    voiceSummarySource: voiceSummary,
    onUserTranscript: onUserTranscript ?? onSend,
    onAbortCurrentTurn,
  });
  const { deactivate: deactivateLiveVoice, ...liveVoiceState } = liveVoice;

  const deactivateVoice = useCallback(() => {
    onAbortCurrentTurn?.();
    deactivateLiveVoice();
    if (resolvedConversationId) {
      dispatch(
        setConversationVoiceSummary({ conversationId: resolvedConversationId, summary: null })
      );
    }
  }, [deactivateLiveVoice, dispatch, onAbortCurrentTurn, resolvedConversationId]);

  return {
    isVoiceActive: liveVoiceState.isActive,
    activateVoice: liveVoiceState.activate,
    deactivateVoice,
    isListening: liveVoiceState.isListening,
    isSpeaking: liveVoiceState.isSpeaking,
    transcript: liveVoiceState.transcript,
    interimTranscript: liveVoiceState.interimTranscript,
    currentSentence: liveVoiceState.currentSentence,
    error: liveVoiceState.error,
  };
}
