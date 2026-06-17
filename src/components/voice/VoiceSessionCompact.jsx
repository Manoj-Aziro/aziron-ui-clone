import PropTypes from 'prop-types';
import { Loader2, Mic, Square, Waves } from 'lucide-react';

import { Button } from '@/components/ui/button';

export function VoiceSessionCompact({
  isConnecting = false,
  isListening = false,
  isSpeaking = false,
  transcript = '',
  interimTranscript = '',
  noiseGateStatus = '',
  onEnd,
}) {
  const statusText = isConnecting
    ? 'Preparing voice chat...'
    : isSpeaking
      ? 'Reading response...'
      : transcript || interimTranscript || 'Listening...';

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border/70 bg-background/70 px-3 py-2 backdrop-blur-sm">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
        {isConnecting ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : isSpeaking ? (
          <Waves className="h-4 w-4" />
        ) : (
          <Mic className={isListening ? 'h-4 w-4 animate-pulse' : 'h-4 w-4'} />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">{statusText}</p>
        {noiseGateStatus ? (
          <p className="truncate text-xs text-muted-foreground">{noiseGateStatus}</p>
        ) : null}
      </div>

      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={onEnd}
        aria-label="End voice session"
        className="shrink-0 rounded-full"
      >
        <Square className="mr-1 h-3.5 w-3.5 fill-current" />
        End
      </Button>
    </div>
  );
}

VoiceSessionCompact.propTypes = {
  isConnecting: PropTypes.bool,
  isListening: PropTypes.bool,
  isSpeaking: PropTypes.bool,
  transcript: PropTypes.string,
  interimTranscript: PropTypes.string,
  noiseGateStatus: PropTypes.string,
  onEnd: PropTypes.func.isRequired,
};
