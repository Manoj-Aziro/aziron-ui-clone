import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { VoiceOverlay } from '../VoiceOverlay';

describe('VoiceOverlay', () => {
  it('returns null when closed', () => {
    const { container } = render(<VoiceOverlay isOpen={false} />);
    expect(container.firstChild).toBeNull();
  });

  it('shows responding text when speaking', () => {
    render(<VoiceOverlay isOpen isSpeaking transcript="hello" interimTranscript="interim" />);
    expect(screen.getByText('Responding…')).toBeInTheDocument();
  });

  it('shows transcript or interim transcript while listening', () => {
    const { rerender } = render(
      <VoiceOverlay isOpen isListening transcript="final transcript" interimTranscript="interim" />
    );
    expect(screen.getByText('final transcript')).toBeInTheDocument();

    rerender(<VoiceOverlay isOpen isListening transcript="" interimTranscript="live interim" />);
    expect(screen.getByText('live interim')).toBeInTheDocument();
  });

  it('falls back to Listening text when no active transcript', () => {
    render(<VoiceOverlay isOpen isListening transcript="" interimTranscript="" />);
    expect(screen.getByText('Listening…')).toBeInTheDocument();
  });

  it('renders inactive visualizer bars when open but not listening/speaking', () => {
    const { container } = render(
      <VoiceOverlay
        isOpen
        isListening={false}
        isSpeaking={false}
        transcript=""
        interimTranscript=""
      />
    );

    expect(screen.getByText('Listening…')).toBeInTheDocument();

    const bars = container.querySelectorAll('span[class*="w-[2px]"]');
    expect(bars).toHaveLength(5);
    bars.forEach((bar) => {
      expect(bar.className).toContain('opacity-30');
      expect(bar.getAttribute('style')).toContain('height: 3px');
    });
  });
});
