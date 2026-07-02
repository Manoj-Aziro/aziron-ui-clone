import PropTypes from 'prop-types';

const RESPONDING_TEXT = 'Responding…';
const LISTENING_TEXT = 'Listening…';
const VISUALIZER_BARS = [
  { id: 'soft-rise', scale: 0.5, delayMs: 0 },
  { id: 'mid-rise', scale: 0.8, delayMs: 80 },
  { id: 'peak', scale: 1, delayMs: 160 },
  { id: 'mid-fall', scale: 0.7, delayMs: 240 },
  { id: 'soft-fall', scale: 0.6, delayMs: 320 },
];

const getStatusText = ({ isSpeaking, isListening, transcript, interimTranscript }) => {
  if (isSpeaking) {
    return RESPONDING_TEXT;
  }

  if (isListening) {
    return transcript || interimTranscript || LISTENING_TEXT;
  }

  return LISTENING_TEXT;
};

/**
 * VoiceOverlay — slim non-blocking voice status bar.
 *
 * Renders as a 52px strip anchored to the bottom of its nearest positioned
 * ancestor (the messages panel).  The chat remains fully visible and scrollable
 * while voice is active.
 *
 * Props:
 *  isOpen           — mount / unmount
 *  isListening      — mic is capturing
 *  isSpeaking       — TTS is playing back
 *  transcript       — confirmed STT text
 *  interimTranscript — in-progress STT text
 */
export function VoiceOverlay({
  isOpen = false,
  isListening = false,
  isSpeaking = false,
  transcript = '',
  interimTranscript = '',
}) {
  if (!isOpen) return null;

  const active = isListening || isSpeaking;

  const statusText = getStatusText({ isSpeaking, isListening, transcript, interimTranscript });

  return (
    <div className="absolute bottom-0 left-0 right-0 z-20 flex h-[52px] items-center gap-3 border-t border-border bg-background/90 px-4 backdrop-blur-sm">
      {/* Mini sound-wave visualiser */}
      <div className="flex shrink-0 items-end justify-center gap-[2px] h-5">
        {VISUALIZER_BARS.map(({ id, scale, delayMs }) => (
          <span
            key={id}
            style={{
              animationDelay: `${delayMs}ms`,
              height: active ? `${Math.round(scale * 20)}px` : '3px',
            }}
            className={[
              'w-[2px] rounded-full bg-primary transition-all duration-300',
              active ? 'animate-bounce' : 'opacity-30',
            ].join(' ')}
          />
        ))}
      </div>

      {/* Status / transcript — single truncated line */}
      <p className="flex-1 truncate text-sm font-medium text-foreground">{statusText}</p>
    </div>
  );
}

VoiceOverlay.propTypes = {
  isOpen: PropTypes.bool,
  isListening: PropTypes.bool,
  isSpeaking: PropTypes.bool,
  transcript: PropTypes.string,
  interimTranscript: PropTypes.string,
};
