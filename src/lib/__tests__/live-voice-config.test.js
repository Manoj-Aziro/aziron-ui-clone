import { describe, expect, it } from 'vitest';

import {
  buildLiveVoiceResolvedConfig,
  buildLiveVoiceSessionRequest,
  buildLiveVoiceIdleInstructions,
  buildLiveVoiceHistoryInstructions,
  buildLiveVoiceReadAloudInstructions,
  buildLiveVoiceRealtimeSession,
  buildVoiceModeRequestMessage,
  LIVE_VOICE_DEFAULT_PREFERENCES,
  LIVE_VOICE_LANGUAGE_MODES,
  LIVE_VOICE_SUPPRESSION_PROFILES,
  LIVE_VOICE_TRANSCRIPTION_LANGUAGE,
  LIVE_VOICE_UI_LOCALE,
  shouldRejectLiveVoiceTranscript,
} from '../live-voice-config';

describe('live voice config', () => {
  it('builds the current realtime session config shape', () => {
    expect(buildLiveVoiceRealtimeSession({ conversationKind: 'dashboard' })).toEqual({
      instructions: buildLiveVoiceIdleInstructions({
        conversationKind: 'dashboard',
        voicePreferences: LIVE_VOICE_DEFAULT_PREFERENCES,
      }),
      audio: {
        input: {
          turn_detection: {
            type: 'server_vad',
            threshold: 0.62,
            prefix_padding_ms: 300,
            silence_duration_ms: 700,
            create_response: false,
          },
          transcription: {
            model: 'whisper-1',
            language: LIVE_VOICE_TRANSCRIPTION_LANGUAGE,
          },
        },
      },
    });

    expect(LIVE_VOICE_UI_LOCALE).toBe('en');
  });

  it('pins idle and read-aloud prompts to english by default', () => {
    const idlePrompt = buildLiveVoiceIdleInstructions({ conversationKind: 'agent' });
    const readAloudPrompt = buildLiveVoiceReadAloudInstructions('Hello from Aziron.');

    expect(idlePrompt).toContain('Reply in English');
    expect(readAloudPrompt).toContain('Preserve the language and meaning');
    expect(readAloudPrompt).toContain('Hello from Aziron.');
  });

  it('wraps voice-mode requests without losing the raw user message', () => {
    const wrapped = buildVoiceModeRequestMessage('Need invoice help');

    expect(wrapped).toContain('[VOICE_MODE_POLICY]');
    expect(wrapped).toContain(
      'Default to English unless the voice session is explicitly in auto-detect mode.'
    );
    expect(wrapped).toContain('User message:');
    expect(wrapped).toContain('Need invoice help');
  });

  it('adds recent history into session instructions', () => {
    const historyMessages = [
      { role: 'user', content: 'What invoices are overdue?' },
      { role: 'assistant', content: 'Three invoices are overdue.' },
    ];

    expect(buildLiveVoiceHistoryInstructions(historyMessages)).toContain(
      'User: What invoices are overdue?'
    );

    const session = buildLiveVoiceRealtimeSession({
      conversationKind: 'dashboard',
      historyMessages,
    });

    expect(session.instructions).toContain('Conversation history so far:');
    expect(session.instructions).toContain('Assistant: Three invoices are overdue.');
  });

  it('keeps server agent instructions ahead of base and history instructions', () => {
    const session = buildLiveVoiceRealtimeSession({
      conversationKind: 'agent',
      agentInstructions:
        'You are the HR helper. A knowledge base is attached to this session. Always call the search_knowledge_base tool.',
      historyMessages: [{ role: 'user', content: 'What is the leave policy?' }],
    });

    expect(session.instructions.startsWith('You are the HR helper.')).toBe(true);
    expect(session.instructions).toContain('search_knowledge_base');
    expect(session.instructions).toContain('Conversation history so far:');
  });

  it('falls back to agent instructions for unknown conversation kinds', () => {
    const fallback = buildLiveVoiceIdleInstructions({ conversationKind: 'unknown' });
    expect(fallback).toContain('an Aziron live voice assistant');
  });

  it('returns empty voice-mode message for blank or non-string input', () => {
    expect(buildVoiceModeRequestMessage('   ')).toBe('');
    expect(buildVoiceModeRequestMessage(null)).toBe('');
  });

  it('builds english-first session request defaults', () => {
    expect(
      buildLiveVoiceSessionRequest({
        agentId: 'agent-1',
        conversationId: 'conv-1',
      })
    ).toEqual({
      agent_id: 'agent-1',
      conversation_id: 'conv-1',
      language_mode: LIVE_VOICE_LANGUAGE_MODES.ENGLISH,
      language: 'en',
      suppression_profile: LIVE_VOICE_SUPPRESSION_PROFILES.AGGRESSIVE,
    });
  });

  it('includes KB and web search overrides in the session request', () => {
    expect(
      buildLiveVoiceSessionRequest({
        agentId: 'agent-1',
        webSearchEnabled: true,
        databaseIds: ['db-1'],
        vectordbCollections: ['col-1', 'col-2'],
      })
    ).toEqual({
      agent_id: 'agent-1',
      web_search_enabled: true,
      database_ids: ['db-1'],
      vectordb_collections: ['col-1', 'col-2'],
      language_mode: LIVE_VOICE_LANGUAGE_MODES.ENGLISH,
      language: 'en',
      suppression_profile: LIVE_VOICE_SUPPRESSION_PROFILES.AGGRESSIVE,
    });
  });

  it('supports auto detect as an explicit opt-in', () => {
    const config = buildLiveVoiceResolvedConfig({
      userLocale: 'hi-IN',
      voicePreferences: {
        languageMode: LIVE_VOICE_LANGUAGE_MODES.AUTO,
        language: 'hi',
        suppressionProfile: LIVE_VOICE_SUPPRESSION_PROFILES.STANDARD,
      },
    });

    expect(config).toEqual({
      languageMode: LIVE_VOICE_LANGUAGE_MODES.AUTO,
      language: 'hi-IN',
      suppressionProfile: LIVE_VOICE_SUPPRESSION_PROFILES.STANDARD,
    });
  });

  it('rejects obvious short noise transcripts', () => {
    expect(shouldRejectLiveVoiceTranscript('um')).toEqual({
      rejected: true,
      reason: 'noise-fragment',
    });
    expect(shouldRejectLiveVoiceTranscript('yes')).toEqual({
      rejected: true,
      reason: 'single-short-word',
    });
    expect(shouldRejectLiveVoiceTranscript('show overdue invoices')).toEqual({
      rejected: false,
      reason: null,
    });
  });
});
