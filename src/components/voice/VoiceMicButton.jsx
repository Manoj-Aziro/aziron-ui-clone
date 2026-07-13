import PropTypes from 'prop-types';
import { Loader2, Mic, MicOff } from 'lucide-react';

import { Button } from '@/components/ui/button';

/**
 * VoiceMicButton — toolbar button to toggle the voice conversation session.
 *
 * Visual states:
 *  - idle        : microphone icon, neutral ghost style
 *  - listening   : microphone icon, red pulsing ring (session is active and listening)
 *  - processing  : spinner (agent is responding, waiting to re-arm mic)
 *
 * Props:
 *  isActive     — whether the voice session is on
 *  isListening  — whether the microphone is currently capturing speech
 *  isProcessing — whether the agent is responding (TTS / waiting for response)
 *  onClick      — toggle handler
 *  className    — extra classes
 */
export function VoiceMicButton({
  isActive = false,
  isListening = false,
  isProcessing = false,
  onClick,
  disabled = false,
  className = '',
}) {
  const iconClassName = ['h-4 w-4', isProcessing && 'animate-spin'].filter(Boolean).join(' ');
  let icon = <MicOff className={iconClassName} />;

  if (isProcessing) {
    icon = <Loader2 className={iconClassName} />;
  } else if (isActive) {
    icon = <Mic className={iconClassName} />;
  }

  return (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      aria-label={isActive ? 'Stop voice session' : 'Start voice session'}
      aria-pressed={isActive}
      onClick={onClick}
      disabled={disabled}
      className={[
        'relative h-8 w-8 shrink-0',
        isListening &&
          'text-red-500 ring-2 ring-red-400 ring-offset-1 ring-offset-background animate-pulse',
        isProcessing && 'text-muted-foreground',
        !isActive && !isListening && !isProcessing && 'text-muted-foreground',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {icon}
    </Button>
  );
}

VoiceMicButton.propTypes = {
  isActive: PropTypes.bool,
  isListening: PropTypes.bool,
  isProcessing: PropTypes.bool,
  onClick: PropTypes.func,
  disabled: PropTypes.bool,
  className: PropTypes.string,
};
