import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import VoiceOrbImp from '../VoiceOrbImp';

const mocks = vi.hoisted(() => ({
  voiceOrb: vi.fn(),
  voiceInputCenter: vi.fn(),
}));

vi.mock('../VoiceOrb', () => ({
  default: (props) => {
    mocks.voiceOrb(props);
    return <div data-testid="voice-orb" />;
  },
}));

vi.mock('../VoiceInputCenter', () => ({
  default: (props) => {
    mocks.voiceInputCenter(props);
    return <div data-testid="voice-input-center" />;
  },
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

describe('VoiceOrbImp', () => {
  it('renders transcript fallback using interim transcript', () => {
    render(
      <VoiceOrbImp
        voiceState="listening"
        stopVoiceInput={vi.fn()}
        isVoiceListening={false}
        isVoiceSpeaking={false}
        voiceTranscript=""
        voiceInterimTranscript="interim text"
      />
    );

    expect(screen.getByText('interim text')).toBeInTheDocument();
  });

  it('maps listening state into orb props', () => {
    render(
      <VoiceOrbImp
        voiceState="listening"
        stopVoiceInput={vi.fn()}
        isVoiceListening
        isVoiceSpeaking={false}
        voiceTranscript="hello"
        voiceInterimTranscript=""
      />
    );

    expect(mocks.voiceInputCenter).toHaveBeenCalledWith(
      expect.objectContaining({ state: 'listening' })
    );
    expect(mocks.voiceOrb).toHaveBeenCalledWith(
      expect.objectContaining({ state: 'listening', size: 82 })
    );
  });

  it('maps speaking state to connecting orb state when not listening', () => {
    render(
      <VoiceOrbImp
        voiceState="speaking"
        stopVoiceInput={vi.fn()}
        isVoiceListening={false}
        isVoiceSpeaking
        voiceTranscript="text"
        voiceInterimTranscript=""
      />
    );

    expect(mocks.voiceOrb).toHaveBeenCalledWith(
      expect.objectContaining({ state: 'connecting', size: 82 })
    );
  });

  it('passes null orb state when neither listening nor speaking', () => {
    render(
      <VoiceOrbImp
        voiceState="idle"
        stopVoiceInput={vi.fn()}
        isVoiceListening={false}
        isVoiceSpeaking={false}
        voiceTranscript="text"
        voiceInterimTranscript=""
      />
    );

    expect(mocks.voiceOrb).toHaveBeenCalledWith(expect.objectContaining({ state: null, size: 82 }));
  });

  it('calls stop handler on stop button click', () => {
    const stopVoiceInput = vi.fn();

    render(
      <VoiceOrbImp
        voiceState="listening"
        stopVoiceInput={stopVoiceInput}
        isVoiceListening
        isVoiceSpeaking={false}
        voiceTranscript="text"
        voiceInterimTranscript=""
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Stop voice mode' }));
    expect(stopVoiceInput).toHaveBeenCalledTimes(1);
  });

  it('renders transient noise gate feedback when provided', () => {
    render(
      <VoiceOrbImp
        voiceState="listening"
        stopVoiceInput={vi.fn()}
        isVoiceListening
        isVoiceSpeaking={false}
        voiceTranscript=""
        voiceInterimTranscript="interim text"
        noiseGateStatus="Background noise ignored until speech is stable."
      />
    );

    expect(
      screen.getByText('Background noise ignored until speech is stable.')
    ).toBeInTheDocument();
  });
});
