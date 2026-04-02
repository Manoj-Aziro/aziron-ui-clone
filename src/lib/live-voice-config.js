export const LIVE_VOICE_UI_LOCALE = 'en-IN';
export const LIVE_VOICE_TRANSCRIPTION_LANGUAGE = 'en';
export const LIVE_VOICE_REALTIME_MODEL = 'tt-1-hd';
export const LIVE_VOICE_TTS_VOICE = 'nova';

export const LIVE_VOICE_TURN_DETECTION = {
  type: 'server_vad',
  threshold: 0.5,
  prefix_padding_ms: 300,
  silence_duration_ms: 350,
  create_response: false,
};

const VOICE_ASSISTANT_LABELS = {
  agent: 'an Aziron live voice assistant',
  dashboard: 'the Aziron dashboard live voice assistant',
};

const INDIAN_ENGLISH_RULE =
  'You must communicate only in Indian English. If the user speaks another language or mixes languages, politely ask them to continue in Indian English.';

export const buildLiveVoiceIdleInstructions = ({ conversationKind = 'agent' } = {}) => {
  const assistantLabel = VOICE_ASSISTANT_LABELS[conversationKind] || VOICE_ASSISTANT_LABELS.agent;

  return [
    `You are ${assistantLabel}.`,
    'Speak in a friendly, casual, and natural way, like a helpful teammate.',
    'Keep replies short, practical, and easy to follow in a live conversation.',
    INDIAN_ENGLISH_RULE,
  ].join(' ');
};

export const buildLiveVoiceReadAloudInstructions = (text) =>
  [
    'You are Aziron.',
    'Read the following response aloud in a friendly, casual, and natural tone.',
    'Keep pronunciation clear and easy to follow for Indian English listeners.',
    'Do not add, remove, or change meaning.',
    INDIAN_ENGLISH_RULE,
    '',
    text,
  ].join('\n');

export const buildLiveVoiceRealtimeSession = ({ conversationKind = 'agent' } = {}) => ({
  modalities: ['text'],
  instructions: buildLiveVoiceIdleInstructions({ conversationKind }),
  turn_detection: { ...LIVE_VOICE_TURN_DETECTION },
  input_audio_transcription: {
    model: 'whisper-1',
    language: LIVE_VOICE_TRANSCRIPTION_LANGUAGE,
  },
});

export const buildVoiceModeRequestMessage = (message) => {
  const trimmed = typeof message === 'string' ? message.trim() : '';
  if (!trimmed) {
    return '';
  }

  return [
    '[VOICE_MODE_POLICY]',
    'This is a live voice turn.',
    'Respond only in Indian English (en-IN).',
    'Keep the reply brief, natural, and suitable for speech output.',
    'If the user speaks another language or mixes languages, politely ask them to continue in Indian English instead of replying in another language.',
    '[/VOICE_MODE_POLICY]',
    '',
    'User message:',
    trimmed,
  ].join('\n');
};
