import { useCallback, useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import {
  addAgentMessage,
  setVoiceSummary as setAgentVoiceSummary,
  stopMessage as stopAgentMessage,
} from '@/redux/slices/agentChatSlice';
import {
  addAgentMessage as addFlowAgentMessage,
  setVoiceSummary as setFlowVoiceSummary,
  stopMessage as stopFlowMessage,
  setAgentConversationId as setFlowConversationId,
} from '@/redux/slices/flowChatSlice';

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

const getUploadedFileMetadataIds = (uploadedFiles) =>
  uploadedFiles.map((file) => file?.fileMetadataId).filter(Boolean);

const getFileMetadataPayload = (fileMetadataIds) =>
  fileMetadataIds.length > 0 ? { fileMetadataIds } : {};

const dispatchFlowVoiceMessage = ({ dispatch, agentId, message, agent, fileMetadataIds }) =>
  dispatch(
    sendFlowMessage({
      agentId,
      message,
      agent,
      voiceMode: true,
      ...getFileMetadataPayload(fileMetadataIds),
    })
  );

const dispatchAgentVoiceMessage = ({
  dispatch,
  agentId,
  message,
  agent,
  fileMetadataIds,
  webSearchEnabled,
  databaseIds,
  vectordbCollections,
}) => {
  dispatch(setAgentVoiceSummary({ agentId, summary: null }));
  return dispatch(
    sendAgentMessage({
      agentId,
      message,
      agent,
      voiceMode: true,
      ...getFileMetadataPayload(fileMetadataIds),
      ...(typeof webSearchEnabled === 'boolean' ? { webSearchEnabled } : {}),
      ...(Array.isArray(databaseIds) ? { databaseIds } : {}),
      ...(Array.isArray(vectordbCollections) ? { vectordbCollections } : {}),
    })
  );
};

const scheduleFlowVoiceAutoClose = (autoCloseTimerRef, deactivateLiveVoiceRef) => {
  if (autoCloseTimerRef.current) {
    clearTimeout(autoCloseTimerRef.current);
  }

  autoCloseTimerRef.current = setTimeout(() => {
    deactivateLiveVoiceRef.current?.deactivate?.();
    autoCloseTimerRef.current = null;
  }, 300);
};

const createVoiceConversationId = () =>
  typeof globalThis !== 'undefined' &&
  globalThis.crypto &&
  typeof globalThis.crypto.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `voice-${Date.now()}-${Math.random().toString(16).slice(2)}`;

const clearTimerRef = (timerRef) => {
  clearTimeout(timerRef.current);
  timerRef.current = null;
};

const getLastInboundAgentMessageId = (messages) => {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index]?.sender === 'agent') {
      return messages[index]?.id ?? '';
    }
  }

  return '';
};

const getResponseAcknowledgementKey = (chatState) => {
  if (!chatState) {
    return 'idle::';
  }

  const messages = Array.isArray(chatState.messages) ? chatState.messages : [];
  return [chatState.voiceSummary ?? '', getLastInboundAgentMessageId(messages)].join('::');
};

const resolveVoiceConversationId = ({ agent, agentId, conversationId, dispatch }) => {
  if (conversationId) {
    return conversationId;
  }

  if (!agent?.isFlow) {
    return null;
  }

  const nextConversationId = createVoiceConversationId();
  dispatch(setFlowConversationId({ agentId, conversationId: nextConversationId }));
  return nextConversationId;
};

const dispatchVoiceSessionEnded = ({ agentId, dispatch, isFlowAgent }) => {
  const addMessageAction = isFlowAgent ? addFlowAgentMessage : addAgentMessage;
  dispatch(
    addMessageAction({
      agentId,
      response: {
        content: 'Voice chat ended.',
        model: 'voice-session',
        metadata: {
          voice_session_event: 'ended',
        },
      },
    })
  );

  const setVoiceSummaryAction = isFlowAgent ? setFlowVoiceSummary : setAgentVoiceSummary;
  dispatch(setVoiceSummaryAction({ agentId, summary: null }));
};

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

const getVoiceChatState = (state, agentId, isFlowAgent) => {
  if (!agentId) return null;
  return isFlowAgent
    ? (state.flowChat?.chats?.[agentId] ?? null)
    : (state.agentChat?.chats?.[agentId] ?? null);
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

  const uploadedFiles = useSelector((state) => {
    const chatState = getVoiceChatState(state, agentId, isFlowAgent);
    return chatState?.uploadedFiles ?? [];
  });

  const voiceSummary = useSelector((state) => {
    const chatState = getVoiceChatState(state, agentId, isFlowAgent);
    return chatState?.voiceSummary ?? null;
  });

  const conversationId = useSelector((state) => {
    const chatState = getVoiceChatState(state, agentId, isFlowAgent);
    return chatState?.conversationId ?? null;
  });

  const conversationHistory = useSelector((state) => {
    const chatState = getVoiceChatState(state, agentId, isFlowAgent);
    return Array.isArray(chatState?.messages) ? chatState.messages : [];
  });

  const responseAcknowledgementKey = useSelector((state) => {
    const chatState = getVoiceChatState(state, agentId, isFlowAgent);
    return getResponseAcknowledgementKey(chatState);
  });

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

    const fileMetadataIds = getUploadedFileMetadataIds(uploadedFiles);

    if (agentRef.current?.isFlow) {
      activeThunkRef.current = dispatchFlowVoiceMessage({
        dispatch,
        agentId,
        message: combined,
        agent: agentRef.current,
        fileMetadataIds,
      });
    } else {
      activeThunkRef.current = dispatchAgentVoiceMessage({
        dispatch,
        agentId,
        message: combined,
        agent: agentRef.current,
        fileMetadataIds,
        webSearchEnabled,
        databaseIds,
        vectordbCollections,
      });
    }

    // For flow agents, close the voice panel after sending since they don't support talkback.
    // Use a small delay so the user sees the message was sent before the panel closes.
    if (isFlowAgentRef.current && deactivateLiveVoiceRef.current) {
      scheduleFlowVoiceAutoClose(autoCloseTimerRef, deactivateLiveVoiceRef);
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
      const stopMessageAction = agentRef.current?.isFlow ? stopFlowMessage : stopAgentMessage;
      dispatch(stopMessageAction({ agentId }));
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
    onResolveConversationId: () =>
      resolveVoiceConversationId({ agent, agentId, conversationId, dispatch }),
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
    clearTimerRef(autoCloseTimerRef);

    // Flush any pending transcript to send as final message
    flushPendingRef.current?.();

    // Clear any pending combine timer (flush already handled the buffer)
    clearTimerRef(combineTimerRef);

    // Close the voice session
    deactivateLiveVoice();

    if (agentId) {
      // Dispatch to correct slice based on agent type
      dispatchVoiceSessionEnded({
        agentId,
        dispatch,
        isFlowAgent: agentRef.current?.isFlow,
      });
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
