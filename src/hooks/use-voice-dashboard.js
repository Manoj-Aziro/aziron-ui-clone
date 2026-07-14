import { useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import {
  addMessage,
  ensureConversationExists,
  setActiveConversation,
  setConversationVoiceSummary,
} from '@/redux/slices/dashboardChatSlice';

import { useLiveVoice } from './use-live-voice';
import { useVoicePreferences } from './use-voice-preferences';

const createVoiceConversationId = () =>
  typeof globalThis !== 'undefined' &&
  globalThis.crypto &&
  typeof globalThis.crypto.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `voice-${Date.now()}-${Math.random().toString(16).slice(2)}`;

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
  const conversationHistory = useSelector((state) => {
    const conversation = state.dashboardChat?.conversations?.[resolvedConversationId] ?? null;
    return Array.isArray(conversation?.messages) ? conversation.messages : [];
  });
  const responseAcknowledgementKey = useSelector((state) => {
    const conversation = state.dashboardChat?.conversations?.[resolvedConversationId] ?? null;
    if (!conversation) {
      return 'idle::';
    }

    const messages = Array.isArray(conversation.messages) ? conversation.messages : [];
    let lastInboundMessageId = '';
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      if (messages[index]?.role !== 'user') {
        lastInboundMessageId = messages[index]?.id ?? '';
        break;
      }
    }

    return [conversation.voiceSummary ?? '', lastInboundMessageId].join('::');
  });
  const { voicePreferences, setVoicePreferences } = useVoicePreferences();
  const ensureVoiceConversationId = useCallback(() => {
    if (resolvedConversationId) {
      return resolvedConversationId;
    }

    const nextConversationId = createVoiceConversationId();
    dispatch(ensureConversationExists({ conversationId: nextConversationId }));
    dispatch(setActiveConversation(nextConversationId));
    return nextConversationId;
  }, [dispatch, resolvedConversationId]);

  const liveVoice = useLiveVoice({
    conversationId: resolvedConversationId,
    conversationHistory,
    conversationKind: 'dashboard',
    voicePreferences,
    voiceSummarySource: voiceSummary,
    responseAcknowledgementKey,
    onUserTranscript: onUserTranscript ?? onSend,
    onAbortCurrentTurn,
    onResolveConversationId: ensureVoiceConversationId,
  });
  const { deactivate: deactivateLiveVoice, ...liveVoiceState } = liveVoice;

  const deactivateVoice = useCallback(() => {
    const targetConversationId =
      resolvedConversationId ?? liveVoiceState.currentConversationId ?? null;
    onAbortCurrentTurn?.();
    deactivateLiveVoice();
    if (targetConversationId) {
      dispatch(
        setConversationVoiceSummary({ conversationId: targetConversationId, summary: null })
      );
      dispatch(
        addMessage({
          conversationId: targetConversationId,
          message: {
            role: 'assistant',
            content: 'Voice chat ended.',
            metadata: { voice_session_event: 'ended' },
          },
        })
      );
    }
  }, [
    deactivateLiveVoice,
    dispatch,
    onAbortCurrentTurn,
    resolvedConversationId,
    liveVoiceState.currentConversationId,
  ]);

  return {
    isVoiceActive: liveVoiceState.isActive,
    isVoiceConnecting: liveVoiceState.isConnecting,
    activateVoice: liveVoiceState.activate,
    deactivateVoice,
    isListening: liveVoiceState.isListening,
    isSpeaking: liveVoiceState.isSpeaking,
    transcript: liveVoiceState.transcript,
    interimTranscript: liveVoiceState.interimTranscript,
    currentSentence: liveVoiceState.currentSentence,
    currentConversationId: liveVoiceState.currentConversationId,
    noiseGateStatus: liveVoiceState.noiseGateStatus,
    voicePreferences,
    setVoicePreferences,
    error: liveVoiceState.error,
  };
}
