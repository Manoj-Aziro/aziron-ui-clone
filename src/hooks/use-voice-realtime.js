import { useCallback, useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { setVoiceSummary, stopMessage } from '@/redux/slices/agentChatSlice';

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

  const voiceSummary = useSelector(
    (state) => state.agentChat?.chats?.[agentId]?.voiceSummary ?? null
  );
  const responseAcknowledgementKey = useSelector((state) => {
    const chatState = state.agentChat?.chats?.[agentId] ?? null;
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
  const isCreateFlowChatRef = useRef(agent?.isFlow === true && agent?.flowChatMode === 'create');

  useEffect(() => {
    isCreateFlowChatRef.current = agent?.isFlow === true && agent?.flowChatMode === 'create';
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

    // On create-flow screen voice talkback is not supported — stop mic after send.
    if (isCreateFlowChatRef.current) {
      deactivateLiveVoiceRef.current?.();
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
      dispatch(stopMessage({ agentId }));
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
    flushPendingRef.current?.();
    handleAbortCurrentTurn();
    deactivateLiveVoice();

    if (agentId) {
      dispatch(setVoiceSummary({ agentId, summary: null }));
    }
  }, [agentId, deactivateLiveVoice, dispatch, handleAbortCurrentTurn]);

  useEffect(() => {
    deactivateLiveVoiceRef.current = deactivateLiveVoice;
  }, [deactivateLiveVoice]);

  return {
    ...liveVoiceState,
    deactivate,
  };
}
