import { describe, expect, it } from 'vitest';

import { shouldIgnoreLiveVoiceSpeechStarted } from '../use-live-voice';

describe('shouldIgnoreLiveVoiceSpeechStarted', () => {
  it('ignores speech_started during the initial post-activation grace window', () => {
    expect(
      shouldIgnoreLiveVoiceSpeechStarted({
        now: 1000,
        ignoreSpeechStartedUntil: 1500,
        suppressUntil: 0,
        isSpeaking: false,
      })
    ).toBe(true);
  });

  it('ignores speech_started during cooldown when the assistant is not speaking', () => {
    expect(
      shouldIgnoreLiveVoiceSpeechStarted({
        now: 1000,
        ignoreSpeechStartedUntil: 0,
        suppressUntil: 1500,
        isSpeaking: false,
      })
    ).toBe(true);
  });

  it('still allows true barge-in while the assistant is speaking', () => {
    expect(
      shouldIgnoreLiveVoiceSpeechStarted({
        now: 1000,
        ignoreSpeechStartedUntil: 1500,
        suppressUntil: 1500,
        isSpeaking: true,
      })
    ).toBe(false);
  });

  it('allows speech_started once the grace window has passed', () => {
    expect(
      shouldIgnoreLiveVoiceSpeechStarted({
        now: 2000,
        ignoreSpeechStartedUntil: 1500,
        suppressUntil: 1500,
        isSpeaking: false,
      })
    ).toBe(false);
  });
});
