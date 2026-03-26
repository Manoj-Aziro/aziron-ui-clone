import { useCallback, useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { addUserMessage, sendAgentMessage } from '@/redux/slices/chatSlice';
import { useVoiceRecognition } from './use-voice-recognition';
import { useVoiceSynthesis } from './use-voice-synthesis';
import { TOOL_NARRATIONS, EVENT_NARRATIONS } from '@/components/voice/tool-narrations';

/**
 * useVoiceConversation — orchestrates voice input + TTS output for an agent chat.
 *
 * Usage:
 *   const voice = useVoiceConversation(agentId, agent);
 *   // activate/deactivate starts/stops the full voice session
 *
 * While active:
 *  - Speech recognition listens for user input.  On a final transcript, it dispatches
 *    sendAgentMessage to the agent and stops listening until the agent responds.
 *  - Incoming SSE events (tool calls, thinking, final responses) are spoken aloud via TTS.
 *  - When the agent finishes responding (status settles back to idle/succeeded), the session
 *    re-arms the microphone so the user can continue speaking.
 *
 * Returns:
 *  {
 *    isActive, activate, deactivate,
 *    isListening, isSpeaking,
 *    transcript, interimTranscript,
 *    currentSentence, toolActivity,
 *    error,
 *  }
 */
export function useVoiceConversation(agentId, agent) {
  const dispatch = useDispatch();

  const recognition = useVoiceRecognition();
  const synthesis = useVoiceSynthesis();

  const [isActive, setIsActive] = useState(false);
  const [toolActivity, setToolActivity] = useState([]); // last 5 tool narration strings
  const [error, setError] = useState(null);

  // Track how many messages have already been processed to detect new arrivals
  const processedCountRef = useRef(0);

  const messages = useSelector((state) => state.chat?.agentChats?.[agentId]?.messages ?? []);
  const status = useSelector((state) => state.chat?.agentChats?.[agentId]?.status ?? 'idle');

  const prevStatusRef = useRef(status);
  const isActiveRef = useRef(false);
  // Set true when agent finishes responding; cleared after mic re-arms
  const awaitingResumeRef = useRef(false);

  // Keep ref in sync for use inside callbacks
  useEffect(() => {
    isActiveRef.current = isActive;
  }, [isActive]);

  // -------------------------------------------------------------------
  // Speak newly arrived agent messages (tool narrations + final responses)
  // -------------------------------------------------------------------
  useEffect(() => {
    if (!isActive || messages.length === 0) return;

    const start = processedCountRef.current;
    if (start >= messages.length) return;

    for (let i = start; i < messages.length; i++) {
      const msg = messages[i];
      if (msg.sender !== 'agent') continue;

      const eventType = msg.metadata?.eventType;
      const toolName = msg.metadata?.tool_name;

      if (eventType === 'tool_execution_start') {
        const narration =
          (toolName && TOOL_NARRATIONS[toolName]) ||
          EVENT_NARRATIONS?.tool_execution_start ||
          'Running a tool…';
        synthesis.speak(narration + ' ');
        setToolActivity((prev) => [narration, ...prev].slice(0, 5));
      } else if (!msg.metadata?.streaming && msg.model !== 'stream-event' && msg.data) {
        // Final (non-streaming, non-event) agent message — speak it in full
        synthesis.speak(msg.data);
        synthesis.flushPending();
      }
    }

    processedCountRef.current = messages.length;
  }, [messages, isActive, synthesis]);

  // -------------------------------------------------------------------
  // When agent finishes: flush synthesis, then re-arm mic after speech ends
  // -------------------------------------------------------------------
  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = status;

    if (!isActive) return;

    if (prev === 'loading' && (status === 'idle' || status === 'succeeded')) {
      synthesis.flushPending();
      if (!synthesis.isSpeaking) {
        // Nothing queued — re-arm mic immediately (small delay to avoid echo)
        setTimeout(() => {
          if (isActiveRef.current) startListening();
        }, 500);
      } else {
        // Synthesis is playing — set flag to re-arm once it finishes
        awaitingResumeRef.current = true;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  // -------------------------------------------------------------------
  // Re-arm mic once synthesis completes after an agent turn
  // -------------------------------------------------------------------
  useEffect(() => {
    if (awaitingResumeRef.current && !synthesis.isSpeaking && isActiveRef.current) {
      awaitingResumeRef.current = false;
      setTimeout(() => {
        if (isActiveRef.current) startListening();
      }, 500);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [synthesis.isSpeaking]);

  // -------------------------------------------------------------------
  // Internal: begin microphone listening
  // -------------------------------------------------------------------
  const startListening = useCallback(() => {
    recognition.start((finalText) => {
      if (!isActiveRef.current || !finalText.trim()) return;

      // Stop listening while agent responds
      recognition.stop();

      // Dispatch user message to agent
      dispatch(addUserMessage({ agentId, message: finalText }));
      dispatch(sendAgentMessage({ agentId, message: finalText, agent }));
    });
  }, [recognition, dispatch, agentId, agent]);

  // -------------------------------------------------------------------
  // Public API: activate / deactivate
  // -------------------------------------------------------------------
  const activate = useCallback(() => {
    setError(null);
    setIsActive(true);
    processedCountRef.current = messages.length; // start fresh from current message count
    awaitingResumeRef.current = false;
    startListening();
  }, [startListening, messages.length]);

  const deactivate = useCallback(() => {
    setIsActive(false);
    awaitingResumeRef.current = false;
    recognition.stop();
    synthesis.stop();
    setToolActivity([]);
  }, [recognition, synthesis]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      recognition.stop();
      synthesis.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    isActive,
    activate,
    deactivate,
    isListening: recognition.isListening,
    isSpeaking: synthesis.isSpeaking,
    transcript: recognition.transcript,
    interimTranscript: recognition.interimTranscript,
    currentSentence: synthesis.currentSentence,
    toolActivity,
    error: error || recognition.error,
  };
}
