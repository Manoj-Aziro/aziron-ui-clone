import { Mic, Volume2, X } from 'lucide-react';
import PropTypes from 'prop-types';

import { Button } from '@/components/ui/button';

const getStatusLabel = ({ isListening, isSpeaking }) => {
  if (isListening) {
    return 'Listening…';
  }

  if (isSpeaking) {
    return 'Speaking…';
  }

  return 'Voice session active';
};

const getToolActivityEntries = (toolActivity) => {
  const occurrenceCounts = new Map();

  return toolActivity.map((item) => {
    const occurrence = occurrenceCounts.get(item) || 0;
    occurrenceCounts.set(item, occurrence + 1);

    return {
      key: `${item}-${occurrence}`,
      text: item,
    };
  });
};

/**
 * VoiceSidePanel — a narrow side panel that shows live voice session status.
 *
 * Layout (top to bottom):
 *  1. Header row: status label + close button
 *  2. Audio visualizer: 5 bars that bounce when speaking/listening
 *  3. Transcript area: interim + final transcript from STT
 *  4. Current TTS sentence being spoken
 *  5. Recent tool activity feed
 *
 * Props:
 *  isOpen           — render null when false
 *  isListening      — microphone is capturing
 *  isSpeaking       — TTS is playing
 *  transcript       — confirmed STT text
 *  interimTranscript — in-progress STT text
 *  currentSentence  — sentence currently being read aloud by TTS
 *  toolActivity     — string[] of recent tool narrations (most-recent first)
 *  onClose          — close handler
 */
export function VoiceSidePanel({
  isOpen = false,
  isListening = false,
  isSpeaking = false,
  transcript = '',
  interimTranscript = '',
  currentSentence = '',
  toolActivity = [],
  onClose,
}) {
  if (!isOpen) return null;

  const statusLabel = getStatusLabel({ isListening, isSpeaking });
  const toolActivityEntries = getToolActivityEntries(toolActivity);

  return (
    <div className="flex h-full w-72 shrink-0 flex-col border-l border-border bg-background/95 backdrop-blur">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <div className="flex items-center gap-2">
          <Mic
            className={[
              'h-4 w-4',
              isListening ? 'text-red-500 animate-pulse' : 'text-muted-foreground',
            ].join(' ')}
          />
          <span className="text-sm font-medium">{statusLabel}</span>
        </div>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          aria-label="Close voice panel"
          onClick={onClose}
          className="h-6 w-6"
        >
          <X className="h-3 w-3" />
        </Button>
      </div>

      {/* Audio visualizer */}
      <div className="flex h-10 items-end justify-center gap-1 px-3 py-2">
        {[1, 2, 3, 4, 5].map((bar) => (
          <span
            key={bar}
            style={{ animationDelay: `${(bar - 1) * 80}ms` }}
            className={[
              'w-1 rounded-full bg-primary transition-all',
              isListening || isSpeaking ? 'animate-bounce' : 'h-1 opacity-30',
              (isListening || isSpeaking) && bar === 1 && 'h-3',
              (isListening || isSpeaking) && bar === 2 && 'h-5',
              (isListening || isSpeaking) && bar === 3 && 'h-7',
              (isListening || isSpeaking) && bar === 4 && 'h-5',
              (isListening || isSpeaking) && bar === 5 && 'h-3',
            ]
              .filter(Boolean)
              .join(' ')}
          />
        ))}
      </div>

      {/* Transcript */}
      <div className="flex-1 overflow-hidden">
        <div className="h-full overflow-y-auto px-3 py-2">
          {transcript && <p className="mb-1 text-sm text-foreground">{transcript}</p>}
          {interimTranscript && (
            <p className="text-sm italic text-muted-foreground">{interimTranscript}</p>
          )}
          {!transcript && !interimTranscript && (
            <p className="text-xs text-muted-foreground">
              {isListening ? 'Say something…' : 'Voice session ready.'}
            </p>
          )}
        </div>
      </div>

      {/* Current TTS sentence */}
      {currentSentence && (
        <div className="border-t border-border px-3 py-2">
          <div className="flex items-start gap-2">
            <Volume2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
            <p className="text-xs text-foreground line-clamp-3">{currentSentence}</p>
          </div>
        </div>
      )}

      {/* Tool activity */}
      {toolActivityEntries.length > 0 && (
        <div className="border-t border-border px-3 py-2">
          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Tool activity
          </p>
          <ul className="space-y-1">
            {toolActivityEntries.map(({ key, text }) => (
              <li key={key} className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary/60" />
                <span className="text-xs text-muted-foreground line-clamp-1">{text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

VoiceSidePanel.propTypes = {
  currentSentence: PropTypes.string,
  interimTranscript: PropTypes.string,
  isListening: PropTypes.bool,
  isOpen: PropTypes.bool,
  isSpeaking: PropTypes.bool,
  onClose: PropTypes.func,
  toolActivity: PropTypes.arrayOf(PropTypes.string),
  transcript: PropTypes.string,
};
