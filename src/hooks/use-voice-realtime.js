import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import {
  addAgentMessage,
  setVoiceSummary as setAgentVoiceSummary,
  stopMessage as stopAgentMessage,
  setAgentConversationId,
} from '@/redux/slices/chatSlice';

import { sendFlowMessage } from '@/redux/thunks/flowChatThunk';
import { sendAgentMessage } from '@/redux/thunks/agentMessageThunk';
import { useLiveVoice } from './use-live-voice';
import { useVoicePreferences } from './use-voice-preferences';

// Minimum word count for buffered transcripts in the legacy combined flow.
// Voice-agent Realtime turns are submitted more eagerly below.
const MIN_WORD_COUNT = 3;

// Debounce window: if another transcript arrives within this ms, combine them
// into a single message instead of firing separate API calls.
const COMBINE_WINDOW_MS = 1800;

const IGNORABLE_VOICE_PHRASES = new Set([
  'hmm',
  'mm',
  'mmm',
  'uh',
  'uhh',
  'um',
  'umm',
  'okay',
  'ok',
  'hello',
  'hey',
]);

const createVoiceConversationId = () =>
  typeof globalThis !== 'undefined' &&
  globalThis.crypto &&
  typeof globalThis.crypto.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `voice-${Date.now()}-${Math.random().toString(16).slice(2)}`;

const shouldIgnoreTranscript = (text, { eager = false } = {}) => {
  const normalized = String(text || '')
    .trim()
    .toLowerCase();
  if (!normalized) {
    return true;
  }

  if (IGNORABLE_VOICE_PHRASES.has(normalized)) {
    return true;
  }

  const wordCount = normalized.split(/\s+/).filter(Boolean).length;
  if (eager) {
    return wordCount < 2 && normalized.length < 8;
  }

  return wordCount < MIN_WORD_COUNT;
};

export function useVoiceRealtime(agentId, agent, options = {}) {
  const {
    webSearchEnabled = undefined,
    databaseIds = undefined,
    vectordbCollections = undefined,
  } = options;
  const dispatch = useDispatch();
  const { voicePreferences, setVoicePreferences } = useVoicePreferences();
  const agentRef = useRef(agent);
  const activeThunkRef = useRef(null);
  useEffect(() => {
    agentRef.current = agent;
  }, [agent]);

  // Pending transcript buffer — accumulates words across short pauses.
  const pendingTextRef = useRef('');
  const combineTimerRef = useRef(null);

  // Determine if this is a flow agent to read from correct state slice
  const isFlowAgent = agent?.isFlow === true;

  const chatState = useSelector((state) => state.chat?.chat ?? null);
  const uploadedFiles = chatState?.uploadedFiles ?? [];
  const voiceSummary = chatState?.voiceSummary ?? null;
  const conversationId = chatState?.conversationId ?? null;
  const conversationHistory = Array.isArray(chatState?.messages) ? chatState.messages : [];

  const responseAcknowledgementKey = useMemo(() => {
    if (!chatState) {
      return 'idle::';
    }

    const messages = Array.isArray(chatState.messages) ? chatState.messages : [];
    let lastInboundMessageId = '';
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      if (messages[index]?.sender === 'agent') {
        lastInboundMessageId = messages[index]?.id ?? '';
        break;
      }
    }

    return [chatState.voiceSummary ?? '', lastInboundMessageId].join('::');
  }, [chatState]);

  // Ref so flushPending can stop live voice without closing the just-dispatched turn.
  const deactivateLiveVoiceRef = useRef(null);
  const isFlowAgentRef = useRef(agent?.isFlow === true);
  const autoCloseTimerRef = useRef(null);

  useEffect(() => {
    isFlowAgentRef.current = agent?.isFlow === true;
  }, [agent]);

  const flushPending = useCallback(() => {
    clearTimeout(combineTimerRef.current);
    combineTimerRef.current = null;

    const combined = pendingTextRef.current.trim();
    pendingTextRef.current = '';

    if (!combined || !agentId) return;

    if (shouldIgnoreTranscript(combined)) {
      const wordCount = combined.split(/\s+/).filter(Boolean).length;
      console.warn(`[VoiceRealtime] dropped short transcript (${wordCount} words): "${combined}"`);
      return;
    }

    const fileMetadataIds = uploadedFiles
      .map((file) => file?.fileMetadataId)
      .filter((fileMetadataId) => Boolean(fileMetadataId));

    if (agentRef.current?.isFlow) {
      activeThunkRef.current = dispatch(
        sendFlowMessage({
          agentId,
          message: combined,
          agent: agentRef.current,
          voiceMode: true,
          ...(fileMetadataIds.length > 0 ? { fileMetadataIds } : {}),
        })
      );
    } else {
      dispatch(setAgentVoiceSummary(null));
      activeThunkRef.current = dispatch(
        sendAgentMessage({
          agentId,
          message: combined,
          agent: agentRef.current,
          voiceMode: true,
          ...(fileMetadataIds.length > 0 ? { fileMetadataIds } : {}),
          ...(typeof webSearchEnabled === 'boolean' ? { webSearchEnabled } : {}),
          ...(Array.isArray(databaseIds) ? { databaseIds } : {}),
          ...(Array.isArray(vectordbCollections) ? { vectordbCollections } : {}),
        })
      );
    }

    // For flow agents, close the voice panel after sending since they don't support talkback.
    // Use a small delay so the user sees the message was sent before the panel closes.
    if (isFlowAgentRef.current && deactivateLiveVoiceRef.current) {
      // Clear any existing auto-close timer
      if (autoCloseTimerRef.current) {
        clearTimeout(autoCloseTimerRef.current);
      }

      autoCloseTimerRef.current = setTimeout(() => {
        deactivateLiveVoiceRef.current?.deactivate?.();
        autoCloseTimerRef.current = null;
      }, 300);
    }
  }, [databaseIds, dispatch, agentId, uploadedFiles, vectordbCollections, webSearchEnabled]);

  const handleUserTranscript = useCallback(
    (text) => {
      if (!agentId || !text?.trim()) return;

      if (!agentRef.current?.isFlow) {
        if (shouldIgnoreTranscript(text, { eager: true })) {
          return;
        }

        pendingTextRef.current = text.trim();
        flushPending();
        return;
      }

      // Append to buffer
      pendingTextRef.current = pendingTextRef.current
        ? `${pendingTextRef.current} ${text.trim()}`
        : text.trim();

      // Reset the combine window — flush only after silence
      clearTimeout(combineTimerRef.current);
      combineTimerRef.current = setTimeout(flushPending, COMBINE_WINDOW_MS);
    },
    [agentId, flushPending]
  );

  const handleAbortCurrentTurn = useCallback(() => {
    // Also clear any pending buffered text when the turn is aborted
    clearTimeout(combineTimerRef.current);
    combineTimerRef.current = null;
    pendingTextRef.current = '';

    if (agentRef.current?.isFlow) {
      activeThunkRef.current?.abort();
      activeThunkRef.current = null;
    } else {
      activeThunkRef.current?.abort?.();
      activeThunkRef.current = null;
      deactivateLiveVoiceRef.current?.cancelRealtimeResponse?.();
    }

    if (agentId) {
      dispatch(stopAgentMessage());
    }
  }, [dispatch, agentId]);

  // Flush pending buffer on deactivate so nothing is lost
  const flushPendingRef = useRef(flushPending);
  useEffect(() => {
    flushPendingRef.current = flushPending;
  }, [flushPending]);

  const liveVoice = useLiveVoice({
    agentId,
    conversationId,
    conversationHistory,
    conversationKind: 'agent',
    voicePreferences,
    webSearchEnabled,
    databaseIds,
    vectordbCollections,
    voiceSummarySource: voiceSummary,
    responseAcknowledgementKey,
    onUserTranscript: handleUserTranscript,
    onResolveConversationId: () => {
      if (conversationId) {
        return conversationId;
      }

      if (!agent?.isFlow) {
        return null;
      }

      const nextConversationId = createVoiceConversationId();
      dispatch(setAgentConversationId(nextConversationId));
      return nextConversationId;
    },
    onAssistantResponse: undefined,
    onAbortCurrentTurn: handleAbortCurrentTurn,
  });
  const {
    deactivate: deactivateLiveVoice,
    submitTextTurn,
    cancelRealtimeResponse,
    ...liveVoiceState
  } = liveVoice;

  const deactivate = useCallback(() => {
    // Clear any pending auto-close timer
    if (autoCloseTimerRef.current) {
      clearTimeout(autoCloseTimerRef.current);
      autoCloseTimerRef.current = null;
    }

    // Flush any pending transcript to send as final message
    flushPendingRef.current?.();

    // Clear any pending combine timer (flush already handled the buffer)
    clearTimeout(combineTimerRef.current);
    combineTimerRef.current = null;

    // Close the voice session
    deactivateLiveVoice();

    if (agentId) {
      dispatch(
        addAgentMessage({
          response: {
            content: 'Voice chat ended.',
            model: 'voice-session',
            metadata: {
              voice_session_event: 'ended',
            },
          },
        })
      );
      dispatch(setAgentVoiceSummary(null));
    }
  }, [agentId, deactivateLiveVoice, dispatch]);

  useEffect(() => {
    deactivateLiveVoiceRef.current = {
      deactivate: deactivateLiveVoice,
      submitTextTurn,
      cancelRealtimeResponse,
    };
  }, [cancelRealtimeResponse, deactivateLiveVoice, submitTextTurn]);

  return {
    ...liveVoiceState,
    deactivate,
    voicePreferences,
    setVoicePreferences,
  };
}
