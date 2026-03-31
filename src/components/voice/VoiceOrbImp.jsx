import { Square } from 'lucide-react';
import VoiceOrb from './VoiceOrb';
import VoiceInputCenter from './VoiceInputCenter';
import { Button } from '@/components/ui/button';
import { VS } from '@/constants/voice-constants';

export default function VoiceOrbImp({
  voiceState,
  stopVoiceInput,
  isVoiceListening,
  isVoiceSpeaking,
  voiceTranscript,
}) {
  console.log('voiceState', voiceState);
  console.log('isVoiceListening', isVoiceListening);
  console.log('isVoiceSpeaking', isVoiceSpeaking);
  console.log('voiceTranscript', voiceTranscript);
  return (
    <div
      className="mx-auto w-full max-w-[460px] rounded-[16px] sm:rounded-[18px] px-3 pt-3 pb-2 sm:px-6 sm:pt-4 sm:pb-4 lg:px-8 lg:pt-5"
      style={{ animation: 'voiceReferenceFade .24s ease-out' }}
    >
      {/* {voiceState === VS.LISTENING && ( */}
      {/*   <div className="mb-2 flex justify-center"> */}
      {/*     <span */}
      {/*       className="text-[11px] sm:text-[12px] font-medium tracking-[0.02em] text-[#c4b5fd] drop-shadow-[0_0_10px_rgba(196,181,253,.28)] dark:text-white/80" */}
      {/*       style={{ animation: 'voiceListeningFade 2.2s ease-in-out infinite' }} */}
      {/*     > */}
      {/*       Listening... */}
      {/*     </span> */}
      {/*   </div> */}
      {/* )} */}

      <div className="text-center">
        <p
          className="mx-auto max-w-[380px] overflow-hidden text-[12px] font-medium leading-[1.45] text-white/96 sm:text-[13px] sm:leading-[1.5] lg:text-[15px] lg:leading-[1.55]"
          style={{
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
          }}
        >
          {voiceTranscript}
        </p>
      </div>

      <div className="relative mt-4 sm:mt-6 flex items-center justify-center">
        <div className="absolute inset-x-[-18px] top-1/2 -translate-y-1/2 sm:inset-x-[-56px] lg:inset-x-[-92px]">
          <div className="relative">
            <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-white/20" />
            <div className="opacity-95">
              <VoiceInputCenter state={voiceState} />
            </div>
          </div>
        </div>

        <div className="relative z-10">
          <div
            className="absolute inset-[-12px] rounded-full border border-[#8b5cf6]/28 sm:inset-[-14px] lg:inset-[-18px]"
            style={{ animation: 'voiceReferenceRing 2.8s ease-in-out infinite' }}
          />

          <div className="absolute inset-[-20px] rounded-full border border-[#6366f1]/18 sm:inset-[-24px] lg:inset-[-30px]" />

          <div className="rounded-full scale-[0.58] sm:scale-[0.84] lg:scale-100 shadow-[0_0_28px_rgba(236,72,153,0.18),0_0_66px_rgba(99,102,241,0.2)]">
            <VoiceOrb state={voiceState === VS.SENDING ? VS.CONNECTING : voiceState} size={82} />
          </div>
        </div>
      </div>

      <div className="mt-2 sm:mt-4 flex justify-center">
        <Button
          onClick={stopVoiceInput}
          aria-label="Stop voice mode"
          variant="outline"
          size="sm"
          className="flex items-center gap-1 z-10 backdrop-blur-md rounded-full bg-opacity-5"
        >
          <Square size={14} className="fill-current" />

          <span>Stop</span>
        </Button>
      </div>
    </div>
  );
}
