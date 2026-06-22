import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { VoiceSidePanel } from '../VoiceSidePanel';

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

describe('VoiceSidePanel', () => {
  it('returns null when closed', () => {
    const { container } = render(<VoiceSidePanel isOpen={false} />);
    expect(container.firstChild).toBeNull();
  });

  it('shows listening status and transcript blocks', () => {
    render(
      <VoiceSidePanel isOpen isListening transcript="final text" interimTranscript="interim text" />
    );

    expect(screen.getByText('Listening…')).toBeInTheDocument();
    expect(screen.getByText('final text')).toBeInTheDocument();
    expect(screen.getByText('interim text')).toBeInTheDocument();
  });

  it('shows speaking status, current sentence and tool activity', () => {
    render(
      <VoiceSidePanel
        isOpen
        isSpeaking
        currentSentence="Now reading this sentence"
        toolActivity={['Calling API', 'Searching logs']}
      />
    );

    expect(screen.getByText('Speaking…')).toBeInTheDocument();
    expect(screen.getByText('Now reading this sentence')).toBeInTheDocument();
    expect(screen.getByText('Tool activity')).toBeInTheDocument();
    expect(screen.getByText('Calling API')).toBeInTheDocument();
    expect(screen.getByText('Searching logs')).toBeInTheDocument();
  });

  it('shows default empty prompt text and supports close', () => {
    const onClose = vi.fn();

    render(<VoiceSidePanel isOpen onClose={onClose} />);

    expect(screen.getByText('Voice session active')).toBeInTheDocument();
    expect(screen.getByText('Voice session ready.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close voice panel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows say something prompt when listening with no transcript', () => {
    render(<VoiceSidePanel isOpen isListening transcript="" interimTranscript="" />);
    expect(screen.getByText('Say something…')).toBeInTheDocument();
  });
});
