import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { VoiceMicButton } from '../VoiceMicButton';

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

describe('VoiceMicButton', () => {
  it('renders idle/off state with start label and pressed false', () => {
    render(<VoiceMicButton />);

    const button = screen.getByRole('button', { name: 'Start voice session' });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(button.className).toContain('text-muted-foreground');
  });

  it('renders active listening style and stop label', () => {
    render(<VoiceMicButton isActive isListening />);

    const button = screen.getByRole('button', { name: 'Stop voice session' });
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(button.className).toContain('ring-2');
    expect(button.className).toContain('animate-pulse');
  });

  it('renders processing state and calls click handler', () => {
    const onClick = vi.fn();

    render(<VoiceMicButton isProcessing onClick={onClick} className="extra-cls" />);

    const button = screen.getByRole('button', { name: 'Start voice session' });
    expect(button.className).toContain('extra-cls');

    const icon = button.querySelector('svg');
    expect(icon?.className.baseVal || icon?.getAttribute('class')).toContain('animate-spin');

    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
