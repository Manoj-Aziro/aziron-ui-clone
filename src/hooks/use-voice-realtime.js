import { useCallback, useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { sendAgentMessage, setVoiceSummary, stopMessage } from '@/redux/slices/chatSlice';

import { useLiveVoice } from './use-live-voice';

export function useVoiceRealtime(agentId, agent) {
  const dispatch = useDispatch();
  const agentRef = useRef(agent);
  const activeThunkRef = useRef(null);
  useEffect(() => {
    agentRef.current = agent;
  }, [agent]);

  const voiceSummary = useSelector(
    (state) => state.chat?.agentChats?.[agentId]?.voiceSummary ?? null
  );
  const responseAcknowledgementKey = useSelector((state) => {
    const chatState = state.chat?.agentChats?.[agentId] ?? null;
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

  const handleUserTranscript = useCallback(
    (text) => {
      if (!agentId || !text?.trim()) {
        return;
      }

      activeThunkRef.current = dispatch(
        sendAgentMessage({
          agentId,
          message: text,
          agent: agentRef.current,
          voiceMode: true,
        })
      );
    },
    [dispatch, agentId]
  );

  const handleAbortCurrentTurn = useCallback(() => {
    activeThunkRef.current?.abort();
    activeThunkRef.current = null;

    if (agentId) {
      dispatch(stopMessage({ agentId }));
    }
  }, [dispatch, agentId]);

  const liveVoice = useLiveVoice({
    conversationKind: 'agent',
    voiceSummarySource: voiceSummary,
    responseAcknowledgementKey,
    onUserTranscript: handleUserTranscript,
    onAbortCurrentTurn: handleAbortCurrentTurn,
  });
  const { deactivate: deactivateLiveVoice, ...liveVoiceState } = liveVoice;

  const deactivate = useCallback(() => {
    handleAbortCurrentTurn();
    deactivateLiveVoice();

    if (agentId) {
      dispatch(setVoiceSummary({ agentId, summary: null }));
    }
  }, [agentId, deactivateLiveVoice, dispatch, handleAbortCurrentTurn]);

  return {
    ...liveVoiceState,
    deactivate,
  };
}
