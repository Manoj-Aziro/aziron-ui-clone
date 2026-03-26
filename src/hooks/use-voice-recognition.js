import { useState, useCallback, useRef, useEffect } from 'react';

import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';

/**
 * useVoiceRecognition — speech-to-text hook.
 *
 * Strategy:
 *  - If window.SpeechRecognition / webkitSpeechRecognition is available, use the Web Speech API
 *    with lang='' (browser auto-detect) for real-time streaming transcripts.
 *  - Otherwise, fall back to MediaRecorder → send audio blob to the Whisper API endpoint.
 *
 * Returns:
 *  { start, stop, transcript, interimTranscript, isListening, error, mode }
 *
 *  - mode: 'webspeech' | 'whisper' | null (null until browser capability is detected)
 *  - start(onFinalCallback): begin listening; onFinalCallback(text) fires for each final segment
 *  - stop(): stop listening immediately
 */
export function useVoiceRecognition() {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [error, setError] = useState(null);
  const [mode, setMode] = useState(null);

  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const onFinalRef = useRef(null);

  useEffect(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      setMode('webspeech');
    } else if (navigator.mediaDevices?.getUserMedia) {
      setMode('whisper');
    }
  }, []);

  const start = useCallback(async (onFinal) => {
    setError(null);
    setTranscript('');
    setInterimTranscript('');
    onFinalRef.current = onFinal;

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (SpeechRecognition) {
      // --- Web Speech API mode ---
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = ''; // empty string → browser auto-detects language

      recognition.onresult = (event) => {
        let interim = '';
        let final = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          if (result.isFinal) {
            final += result[0].transcript;
          } else {
            interim += result[0].transcript;
          }
        }
        if (interim) setInterimTranscript(interim);
        if (final) {
          setTranscript((prev) => prev + final);
          setInterimTranscript('');
          onFinalRef.current?.(final.trim());
        }
      };

      recognition.onerror = (event) => {
        setError(event.error || 'speech recognition error');
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
    } else if (navigator.mediaDevices?.getUserMedia) {
      // --- MediaRecorder / Whisper fallback ---
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mediaRecorder = new MediaRecorder(stream);
        audioChunksRef.current = [];

        mediaRecorder.ondataavailable = (e) => {
          if (e.data.size > 0) audioChunksRef.current.push(e.data);
        };

        mediaRecorder.onstop = async () => {
          // Stop all tracks to release the microphone
          stream.getTracks().forEach((t) => t.stop());

          const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
          audioChunksRef.current = [];

          try {
            const formData = new FormData();
            formData.append('audio', blob, 'recording.webm');
            const response = await apiClient.post(
              API_ENDPOINTS.VOICE.TRANSCRIBE,
              formData,
              { headers: { 'Content-Type': 'multipart/form-data' } }
            );
            const text = response.data?.transcript?.trim() ?? '';
            if (text) {
              setTranscript(text);
              onFinalRef.current?.(text);
            }
          } catch (err) {
            setError(err?.message ?? 'transcription failed');
          }
        };

        mediaRecorderRef.current = mediaRecorder;
        mediaRecorder.start(1000); // collect in 1-second chunks
        setIsListening(true);
      } catch (err) {
        setError(err?.message ?? 'microphone access denied');
      }
    } else {
      setError('Voice recognition is not supported in this browser');
    }
  }, []);

  const stop = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== 'inactive'
    ) {
      mediaRecorderRef.current.stop(); // triggers onstop → Whisper call
      mediaRecorderRef.current = null;
    }
    setIsListening(false);
    setInterimTranscript('');
  }, []);

  return {
    start,
    stop,
    transcript,
    interimTranscript,
    isListening,
    error,
    mode,
  };
}
