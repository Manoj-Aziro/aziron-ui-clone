import { describe, expect, it } from 'vitest';

import {
  buildLiveVoiceIdleInstructions,
  buildLiveVoiceReadAloudInstructions,
  buildLiveVoiceRealtimeSession,
  buildVoiceModeRequestMessage,
  LIVE_VOICE_TRANSCRIPTION_LANGUAGE,
  LIVE_VOICE_UI_LOCALE,
} from '../live-voice-config';

describe('live voice config', () => {
  it('builds a fixed Indian English realtime session config', () => {
    expect(buildLiveVoiceRealtimeSession({ conversationKind: 'dashboard' })).toEqual({
      modalities: ['text'],
      instructions: buildLiveVoiceIdleInstructions({ conversationKind: 'dashboard' }),
      turn_detection: {
        type: 'server_vad',
        threshold: 0.5,
        prefix_padding_ms: 300,
        silence_duration_ms: 350,
        create_response: false,
      },
      input_audio_transcription: {
        model: 'whisper-1',
        language: LIVE_VOICE_TRANSCRIPTION_LANGUAGE,
      },
    });

    expect(LIVE_VOICE_UI_LOCALE).toBe('en-IN');
  });

  it('pins both idle and read-aloud prompts to Indian English', () => {
    const idlePrompt = buildLiveVoiceIdleInstructions({ conversationKind: 'agent' });
    const readAloudPrompt = buildLiveVoiceReadAloudInstructions('Hello from Aziron.');

    expect(idlePrompt).toContain('Indian English');
    expect(readAloudPrompt).toContain('Indian English');
    expect(readAloudPrompt).toContain('Hello from Aziron.');
  });

  it('wraps voice-mode requests without losing the raw user message', () => {
    const wrapped = buildVoiceModeRequestMessage('Need invoice help');

    expect(wrapped).toContain('[VOICE_MODE_POLICY]');
    expect(wrapped).toContain('Respond only in Indian English (en-IN).');
    expect(wrapped).toContain('User message:');
    expect(wrapped).toContain('Need invoice help');
  });

  it('falls back to agent instructions for unknown conversation kinds', () => {
    const fallback = buildLiveVoiceIdleInstructions({ conversationKind: 'unknown' });
    expect(fallback).toContain('an Aziron live voice assistant');
  });

  it('returns empty voice-mode message for blank or non-string input', () => {
    expect(buildVoiceModeRequestMessage('   ')).toBe('');
    expect(buildVoiceModeRequestMessage(null)).toBe('');
  });
});
