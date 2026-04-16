import { useCallback, useEffect, useRef } from 'react';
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
import { useLiveVoice } from './use-live-voice';

// Minimum word count for a transcript to be dispatched as a message.
// Single words / short noise bursts ("Mmm", "You know", "Okay") are ignored.
const MIN_WORD_COUNT = 3;

// Debounce window: if another transcript arrives within this ms, combine them
// into a single message instead of firing separate API calls.
const COMBINE_WINDOW_MS = 1800;

export function useVoiceRealtime(agentId, agent) {
  const dispatch = useDispatch();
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

  const voiceSummary = useSelector((state) => {
    if (isFlowAgent) {
      return state.flowChat?.chats?.[agentId]?.voiceSummary ?? null;
    }
    return state.agentChat?.chats?.[agentId]?.voiceSummary ?? null;
  });

  const responseAcknowledgementKey = useSelector((state) => {
    const chatState = isFlowAgent
      ? (state.flowChat?.chats?.[agentId] ?? null)
      : (state.agentChat?.chats?.[agentId] ?? null);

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

    const wordCount = combined.split(/\s+/).filter(Boolean).length;
    if (wordCount < MIN_WORD_COUNT) {
      console.log(`[VoiceRealtime] dropped short transcript (${wordCount} words): "${combined}"`);
      return;
    }

    const voiceThunk = agentRef.current?.isFlow ? sendFlowMessage : sendAgentMessage;
    activeThunkRef.current = dispatch(
      voiceThunk({
        agentId,
        message: combined,
        agent: agentRef.current,
        voiceMode: true,
      })
    );

    // For flow agents, close the voice panel after sending since they don't support talkback.
    // Use a small delay so the user sees the message was sent before the panel closes.
    if (isFlowAgentRef.current && deactivateLiveVoiceRef.current) {
      // Clear any existing auto-close timer
      if (autoCloseTimerRef.current) {
        clearTimeout(autoCloseTimerRef.current);
      }

      autoCloseTimerRef.current = setTimeout(() => {
        deactivateLiveVoiceRef.current?.();
        autoCloseTimerRef.current = null;
      }, 300);
    }
  }, [dispatch, agentId]);

  const handleUserTranscript = useCallback(
    (text) => {
      if (!agentId || !text?.trim()) return;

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

    activeThunkRef.current?.abort();
    activeThunkRef.current = null;

    if (agentId) {
      // Dispatch to correct slice based on agent type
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
    conversationKind: 'agent',
    voiceSummarySource: voiceSummary,
    responseAcknowledgementKey,
    onUserTranscript: handleUserTranscript,
    onAbortCurrentTurn: handleAbortCurrentTurn,
  });
  const { deactivate: deactivateLiveVoice, ...liveVoiceState } = liveVoice;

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
      // Dispatch to correct slice based on agent type
      const setVoiceSummaryAction = agentRef.current?.isFlow
        ? setFlowVoiceSummary
        : setAgentVoiceSummary;
      dispatch(setVoiceSummaryAction({ agentId, summary: null }));
    }
  }, [agentId, deactivateLiveVoice, dispatch]);

  useEffect(() => {
    deactivateLiveVoiceRef.current = deactivateLiveVoice;
  }, [deactivateLiveVoice]);

  return {
    ...liveVoiceState,
    deactivate,
  };
}
