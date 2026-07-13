import PropTypes from 'prop-types';
import { Mic2, Waves } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  LIVE_VOICE_LANGUAGE_MODE_OPTIONS,
  LIVE_VOICE_SUPPRESSION_PROFILE_OPTIONS,
} from '@/lib/live-voice-config';

export function VoiceSettingsControl({
  languageMode,
  suppressionProfile,
  onLanguageModeChange,
  onSuppressionProfileChange,
  className = '',
}) {
  return (
    <div
      className={[
        'flex flex-wrap items-center gap-2 rounded-2xl border border-border/60 bg-background/60 px-3 py-2 backdrop-blur-sm',
        className,
      ].join(' ')}
    >
      <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <Mic2 className="h-3.5 w-3.5" />
        <span>Voice</span>
      </div>

      <Select value={languageMode} onValueChange={onLanguageModeChange}>
        <SelectTrigger className="h-8 w-[144px] rounded-full border-border/70 bg-background/80 text-xs">
          <SelectValue placeholder="Language" />
        </SelectTrigger>
        <SelectContent>
          {LIVE_VOICE_LANGUAGE_MODE_OPTIONS.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={suppressionProfile} onValueChange={onSuppressionProfileChange}>
        <SelectTrigger className="h-8 w-[144px] rounded-full border-border/70 bg-background/80 text-xs">
          <SelectValue placeholder="Suppression" />
        </SelectTrigger>
        <SelectContent>
          {LIVE_VOICE_SUPPRESSION_PROFILE_OPTIONS.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="pointer-events-none ml-auto h-8 rounded-full text-xs text-muted-foreground"
      >
        <Waves className="mr-1 h-3.5 w-3.5" />
        Noise gate on
      </Button>
    </div>
  );
}

VoiceSettingsControl.propTypes = {
  languageMode: PropTypes.string.isRequired,
  suppressionProfile: PropTypes.string.isRequired,
  onLanguageModeChange: PropTypes.func.isRequired,
  onSuppressionProfileChange: PropTypes.func.isRequired,
  className: PropTypes.string,
};
