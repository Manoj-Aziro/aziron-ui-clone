import { useEffect, useState } from 'react';

import {
  LIVE_VOICE_DEFAULT_PREFERENCES,
  resolveLiveVoicePreferences,
} from '@/lib/live-voice-config';

const VOICE_PREFERENCES_STORAGE_KEY = 'aziron:live-voice-preferences:v1';

const loadStoredPreferences = () => {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return LIVE_VOICE_DEFAULT_PREFERENCES;
  }

  try {
    const raw = window.localStorage.getItem(VOICE_PREFERENCES_STORAGE_KEY);
    if (!raw) {
      return LIVE_VOICE_DEFAULT_PREFERENCES;
    }

    return resolveLiveVoicePreferences(JSON.parse(raw));
  } catch {
    return LIVE_VOICE_DEFAULT_PREFERENCES;
  }
};

export function useVoicePreferences() {
  const [voicePreferences, setVoicePreferences] = useState(() => loadStoredPreferences());

  useEffect(() => {
    const resolved = resolveLiveVoicePreferences(voicePreferences);
    try {
      window.localStorage.setItem(VOICE_PREFERENCES_STORAGE_KEY, JSON.stringify(resolved));
    } catch {
      /* ignore persistence failures */
    }
  }, [voicePreferences]);

  return {
    voicePreferences,
    setVoicePreferences: (nextValue) => {
      setVoicePreferences((currentValue) =>
        resolveLiveVoicePreferences(
          typeof nextValue === 'function' ? nextValue(currentValue) : nextValue
        )
      );
    },
  };
}
