export const LIVE_VOICE_UI_LOCALE = 'en';
export const LIVE_VOICE_LANGUAGE_MODES = {
  ENGLISH: 'english',
  AUTO: 'auto',
};
export const LIVE_VOICE_SUPPRESSION_PROFILES = {
  STANDARD: 'standard',
  AGGRESSIVE: 'aggressive',
};
export const LIVE_VOICE_DEFAULT_PREFERENCES = {
  languageMode: LIVE_VOICE_LANGUAGE_MODES.ENGLISH,
  language: 'en',
  suppressionProfile: LIVE_VOICE_SUPPRESSION_PROFILES.AGGRESSIVE,
};
export const LIVE_VOICE_TRANSCRIPTION_LANGUAGE = LIVE_VOICE_DEFAULT_PREFERENCES.language;
export const LIVE_VOICE_REALTIME_MODEL = 'gpt-realtime';
export const LIVE_VOICE_TTS_VOICE = 'nova';
export const LIVE_VOICE_LIVEKIT_ENABLED =
  (import.meta.env.VITE_LIVEKIT_VOICE_ENABLED ?? 'true') !== 'false';

export const LIVE_VOICE_TURN_DETECTION = {
  type: 'server_vad',
  threshold: 0.62,
  prefix_padding_ms: 300,
  silence_duration_ms: 700,
  create_response: false,
};

const VOICE_ASSISTANT_LABELS = {
  agent: 'an Aziron live voice assistant',
  dashboard: 'the Aziron dashboard live voice assistant',
};

const DEFAULT_VOICE_LANGUAGE_RULE =
  'Reply in English unless the voice session explicitly uses auto-detect or the user asks to switch languages.';
const AUTO_DETECT_LANGUAGE_RULE =
  'Reply in the same language as the user whenever possible. If the user switches languages, follow their latest language naturally.';
const SHORT_NOISE_PATTERN =
  /^(?:um+|uh+|hm+|mm+|hmm+|ah+|eh+|oh+|ha+|a+|e+|o+|la+|na+|ta+|da+|ba+|pa+|ka+|ga+|ra+|ya+|noise|static)[.!?,\s]*$/i;
const REPETITIVE_FRAGMENT_PATTERN = /^([a-z]{1,3})(?:[\s-]+\1){1,}$/i;

export const LIVE_VOICE_LANGUAGE_MODE_OPTIONS = [
  { value: LIVE_VOICE_LANGUAGE_MODES.ENGLISH, label: 'English' },
  { value: LIVE_VOICE_LANGUAGE_MODES.AUTO, label: 'Auto Detect' },
];

export const LIVE_VOICE_SUPPRESSION_PROFILE_OPTIONS = [
  { value: LIVE_VOICE_SUPPRESSION_PROFILES.AGGRESSIVE, label: 'Aggressive' },
  { value: LIVE_VOICE_SUPPRESSION_PROFILES.STANDARD, label: 'Standard' },
];

export const normalizeLiveVoiceLanguageMode = (value) =>
  value === LIVE_VOICE_LANGUAGE_MODES.AUTO
    ? LIVE_VOICE_LANGUAGE_MODES.AUTO
    : LIVE_VOICE_LANGUAGE_MODES.ENGLISH;

export const normalizeLiveVoiceSuppressionProfile = (value) =>
  value === LIVE_VOICE_SUPPRESSION_PROFILES.STANDARD
    ? LIVE_VOICE_SUPPRESSION_PROFILES.STANDARD
    : LIVE_VOICE_SUPPRESSION_PROFILES.AGGRESSIVE;

export const resolveLiveVoicePreferences = (preferences = {}) => {
  const languageMode = normalizeLiveVoiceLanguageMode(preferences?.languageMode);
  const languageCandidate = normalizeLocaleCandidate(preferences?.language) || 'en';
  const language = languageMode === LIVE_VOICE_LANGUAGE_MODES.AUTO ? languageCandidate : 'en';

  return {
    languageMode,
    language,
    suppressionProfile: normalizeLiveVoiceSuppressionProfile(preferences?.suppressionProfile),
  };
};

const normalizeLocaleCandidate = (value) => {
  const candidate = String(value || '').trim();
  if (!candidate) {
    return '';
  }

  return candidate.replaceAll('_', '-');
};

export const resolveLiveVoiceLocale = () => {
  const htmlLang =
    typeof document !== 'undefined' ? normalizeLocaleCandidate(document.documentElement?.lang) : '';
  if (htmlLang) {
    return htmlLang;
  }

  if (typeof navigator !== 'undefined') {
    const preferredNavigatorLocale = normalizeLocaleCandidate(navigator.languages?.[0]);
    if (preferredNavigatorLocale) {
      return preferredNavigatorLocale;
    }

    const navigatorLocale = normalizeLocaleCandidate(navigator.language);
    if (navigatorLocale) {
      return navigatorLocale;
    }
  }

  return LIVE_VOICE_UI_LOCALE;
};

export const resolveLiveVoiceTranscriptionLanguage = (locale = '', preferences = {}) => {
  const resolvedPreferences = resolveLiveVoicePreferences(preferences);
  if (resolvedPreferences.languageMode === LIVE_VOICE_LANGUAGE_MODES.AUTO) {
    return normalizeLocaleCandidate(locale) || resolvedPreferences.language || null;
  }

  return LIVE_VOICE_TRANSCRIPTION_LANGUAGE;
};

export const buildLiveVoiceIdleInstructions = ({
  conversationKind = 'agent',
  voicePreferences = LIVE_VOICE_DEFAULT_PREFERENCES,
} = {}) => {
  const assistantLabel = VOICE_ASSISTANT_LABELS[conversationKind] || VOICE_ASSISTANT_LABELS.agent;
  const resolvedPreferences = resolveLiveVoicePreferences(voicePreferences);
  const languageRule =
    resolvedPreferences.languageMode === LIVE_VOICE_LANGUAGE_MODES.AUTO
      ? AUTO_DETECT_LANGUAGE_RULE
      : DEFAULT_VOICE_LANGUAGE_RULE;

  return [
    `You are ${assistantLabel}.`,
    'Speak in a friendly, casual, and natural way, like a helpful teammate.',
    'Keep replies short, practical, and easy to follow in a live conversation.',
    languageRule,
  ].join(' ');
};

const normalizeConversationHistoryText = (value) =>
  String(value || '')
    .replace(/\s+/g, ' ')
    .trim();

const roleLabelForHistory = (role) => {
  if (role === 'agent' || role === 'assistant') {
    return 'Assistant';
  }
  return 'User';
};

export const buildLiveVoiceHistoryInstructions = (historyMessages = []) => {
  if (!Array.isArray(historyMessages) || historyMessages.length === 0) {
    return '';
  }

  const recentMessages = historyMessages
    .filter((message) => {
      const role = String(message?.role ?? message?.sender ?? '')
        .trim()
        .toLowerCase();
      return role === 'user' || role === 'assistant' || role === 'agent';
    })
    .slice(-12)
    .map((message) => {
      const role = String(message?.role ?? message?.sender ?? '')
        .trim()
        .toLowerCase();
      const content = normalizeConversationHistoryText(
        message?.content ?? message?.data ?? message?.message ?? ''
      );
      if (!content) {
        return null;
      }

      return `${roleLabelForHistory(role)}: ${content.slice(0, 800)}`;
    })
    .filter(Boolean);

  if (recentMessages.length === 0) {
    return '';
  }

  return [
    'Conversation history so far:',
    ...recentMessages,
    'Continue naturally from this context and avoid repeating earlier answers unless the user asks.',
  ].join('\n');
};

export const buildLiveVoiceReadAloudInstructions = (
  text,
  voicePreferences = LIVE_VOICE_DEFAULT_PREFERENCES
) =>
  [
    'You are Aziron.',
    'Read the following response aloud in a friendly, casual, and natural tone.',
    'Preserve the language and meaning of the original text.',
    'Do not add, remove, or change meaning.',
    resolveLiveVoicePreferences(voicePreferences).languageMode === LIVE_VOICE_LANGUAGE_MODES.AUTO
      ? AUTO_DETECT_LANGUAGE_RULE
      : DEFAULT_VOICE_LANGUAGE_RULE,
    '',
    text,
  ].join('\n');

export const buildLiveVoiceSessionRequest = ({
  agentId,
  conversationId,
  voicePreferences,
  webSearchEnabled,
  databaseIds,
  vectordbCollections,
} = {}) => {
  const resolvedPreferences = resolveLiveVoicePreferences(voicePreferences);

  return {
    ...(agentId ? { agent_id: agentId } : {}),
    ...(conversationId ? { conversation_id: conversationId } : {}),
    ...(typeof webSearchEnabled === 'boolean' ? { web_search_enabled: webSearchEnabled } : {}),
    ...(Array.isArray(databaseIds) && databaseIds.length > 0 ? { database_ids: databaseIds } : {}),
    ...(Array.isArray(vectordbCollections) && vectordbCollections.length > 0
      ? { vectordb_collections: vectordbCollections }
      : {}),
    language_mode: resolvedPreferences.languageMode,
    language: resolvedPreferences.language,
    suppression_profile: resolvedPreferences.suppressionProfile,
  };
};

export const buildLiveVoiceResolvedConfig = ({
  userLocale,
  voicePreferences = LIVE_VOICE_DEFAULT_PREFERENCES,
} = {}) => {
  const resolvedPreferences = resolveLiveVoicePreferences(voicePreferences);

  return {
    languageMode: resolvedPreferences.languageMode,
    language:
      resolvedPreferences.languageMode === LIVE_VOICE_LANGUAGE_MODES.AUTO
        ? resolveLiveVoiceTranscriptionLanguage(userLocale, resolvedPreferences)
        : 'en',
    suppressionProfile: resolvedPreferences.suppressionProfile,
  };
};

export const getLiveVoiceSuppressionTuning = (suppressionProfile) => {
  const resolvedProfile = normalizeLiveVoiceSuppressionProfile(suppressionProfile);
  if (resolvedProfile === LIVE_VOICE_SUPPRESSION_PROFILES.STANDARD) {
    return {
      autoGainControl: false,
      gateOpenThreshold: 0.024,
      gateCloseThreshold: 0.013,
      minSpeechMs: 120,
      minSilenceMs: 520,
      holdMs: 180,
      noiseFloorMultiplier: 1.75,
      analyserFftSize: 2048,
      gainBoost: 1.08,
    };
  }

  return {
    autoGainControl: true,
    gateOpenThreshold: 0.03,
    gateCloseThreshold: 0.016,
    minSpeechMs: 130,
    minSilenceMs: 650,
    holdMs: 220,
    noiseFloorMultiplier: 1.95,
    analyserFftSize: 2048,
    gainBoost: 1.12,
  };
};

export const buildLiveVoiceRealtimeSession = ({
  conversationKind = 'agent',
  userLocale,
  tools = [],
  toolChoice,
  historyMessages = [],
  voicePreferences = LIVE_VOICE_DEFAULT_PREFERENCES,
  agentInstructions = '',
} = {}) => {
  const resolvedConfig = buildLiveVoiceResolvedConfig({ userLocale, voicePreferences });
  const transcriptionLanguage = resolveLiveVoiceTranscriptionLanguage(userLocale, resolvedConfig);
  const historyInstructions = buildLiveVoiceHistoryInstructions(historyMessages);
  const baseInstructions = buildLiveVoiceIdleInstructions({
    conversationKind,
    voicePreferences: resolvedConfig,
  });

  // Server-provided agent instructions (system prompt, knowledge base guidance)
  // must survive this session.update, which otherwise replaces them entirely.
  const instructions = [
    String(agentInstructions || '').trim(),
    baseInstructions,
    historyInstructions,
  ]
    .filter(Boolean)
    .join('\n\n');

  const session = {
    instructions,
    audio: {
      input: {
        turn_detection: { ...LIVE_VOICE_TURN_DETECTION },
        transcription: {
          model: 'whisper-1',
          ...(transcriptionLanguage ? { language: transcriptionLanguage } : {}),
        },
      },
    },
  };

  if (Array.isArray(tools) && tools.length > 0) {
    session.tools = tools;
    if (toolChoice) {
      session.tool_choice = toolChoice;
    }
  }

  return session;
};

export const buildVoiceModeRequestMessage = (message) => {
  const trimmed = typeof message === 'string' ? message.trim() : '';
  if (!trimmed) {
    return '';
  }

  return [
    '[VOICE_MODE_POLICY]',
    'This is a live voice turn.',
    'Keep the reply brief, natural, and suitable for speech output.',
    'Default to English unless the voice session is explicitly in auto-detect mode.',
    '[/VOICE_MODE_POLICY]',
    '',
    'User message:',
    trimmed,
  ].join('\n');
};

export const shouldRejectLiveVoiceTranscript = (text) => {
  const normalized = String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized) {
    return { rejected: true, reason: 'empty' };
  }

  const bare = normalized.replace(/[^\p{L}\p{N}\s'-]/gu, '').trim();
  const words = bare ? bare.split(/\s+/).filter(Boolean) : [];
  if (SHORT_NOISE_PATTERN.test(normalized) || REPETITIVE_FRAGMENT_PATTERN.test(bare)) {
    return { rejected: true, reason: 'noise-fragment' };
  }

  if (words.length === 1 && words[0].length <= 2) {
    return { rejected: true, reason: 'too-short' };
  }

  if (words.length === 1 && words[0].length <= 4 && /^[a-z]+$/i.test(words[0])) {
    return { rejected: true, reason: 'single-short-word' };
  }

  return { rejected: false, reason: null };
};
