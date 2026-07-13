import PropTypes from 'prop-types';
import { Square } from 'lucide-react';
import VoiceOrb from './VoiceOrb';
import VoiceInputCenter from './VoiceInputCenter';
import { Button } from '@/components/ui/button';
import { VS } from '@/constants/voice-constants';

const getOrbState = ({ isVoiceListening, isVoiceSpeaking }) => {
  if (isVoiceListening) {
    return VS.LISTENING;
  }

  if (isVoiceSpeaking) {
    return VS.CONNECTING;
  }

  return null;
};

export default function VoiceOrbImp({
  voiceState,
  stopVoiceInput,
  isVoiceListening,
  isVoiceSpeaking,
  voiceTranscript,
  voiceInterimTranscript,
  noiseGateStatus,
}) {
  const orbState = getOrbState({ isVoiceListening, isVoiceSpeaking });

  return (
    <div
      className="
        mx-auto w-full max-w-[460px] max-h-full
        rounded-[16px] px-3 pt-3 pb-2
        [container-type:inline-size]
        @sm:rounded-[18px] @sm:px-6 @sm:pt-4 @sm:pb-4
        @lg:px-8 @lg:pt-5
        flex flex-col
      "
      style={{ animation: 'voiceReferenceFade .24s ease-out' }}
    >
      {/* Transcript */}
      <div className="text-center flex-shrink-0">
        <p className="mx-auto max-w-[380px] text-[12px] font-medium leading-[1.45] text-white/96 sm:text-[13px] sm:leading-[1.5] lg:text-[15px] lg:leading-[1.55] line-clamp-2">
          {voiceTranscript || voiceInterimTranscript}
        </p>
        {noiseGateStatus ? (
          <p className="mx-auto mt-2 max-w-[320px] text-[11px] leading-[1.4] text-white/70">
            {noiseGateStatus}
          </p>
        ) : null}
      </div>

      {/* Wave + Orb */}
      <div className="relative mt-4 flex items-center justify-center @sm:mt-6 flex-1 min-h-0">
        {/* Wave container */}
        <div
          className="
            absolute top-1/2 -translate-y-1/2
            inset-x-[-18px]
            @sm:inset-x-[-56px]
            @lg:inset-x-[-92px]
          "
        >
          <div className="relative">
            <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-white/20" />
            <div className="opacity-95">
              <VoiceInputCenter state={voiceState} />
            </div>
          </div>
        </div>

        {/* Orb */}
        <div className="relative z-10">
          {/* Inner animated ring */}
          <div
            className="
              absolute rounded-full border border-[#8b5cf6]/28
              inset-[-12px]
              @sm:inset-[-14px]
              @lg:inset-[-18px]
            "
            style={{ animation: 'voiceReferenceRing 2.8s ease-in-out infinite' }}
          />

          {/* Outer ring */}
          <div
            className="
              absolute rounded-full border border-[#6366f1]/18
              inset-[-20px]
              @sm:inset-[-24px]
              @lg:inset-[-30px]
            "
          />

          {/* Orb scale */}
          <div
            className="
              rounded-full
              scale-[0.58]
              @sm:scale-[0.84]
              @lg:scale-100
              shadow-[0_0_28px_rgba(236,72,153,0.18),0_0_66px_rgba(99,102,241,0.2)]
            "
          >
            <VoiceOrb state={orbState} size={82} />
          </div>
        </div>
      </div>

      {/* Stop Button */}
      <div className="mt-2 flex justify-center @sm:mt-4 flex-shrink-0">
        <Button
          onClick={stopVoiceInput}
          aria-label="Stop voice mode"
          variant="outline"
          size="sm"
          className="
            flex items-center gap-1 z-10
            backdrop-blur-md rounded-full bg-opacity-5
          "
        >
          <Square size={14} className="fill-current" />
          <span>Stop</span>
        </Button>
      </div>
    </div>
  );
}

VoiceOrbImp.propTypes = {
  voiceState: PropTypes.string,
  stopVoiceInput: PropTypes.func.isRequired,
  isVoiceListening: PropTypes.bool,
  isVoiceSpeaking: PropTypes.bool,
  voiceTranscript: PropTypes.string,
  voiceInterimTranscript: PropTypes.string,
  noiseGateStatus: PropTypes.string,
};
