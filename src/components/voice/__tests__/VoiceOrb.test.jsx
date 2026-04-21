import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import VoiceOrb from '../VoiceOrb';

describe('VoiceOrb', () => {
  it('renders default idle orb with microphone icon', () => {
    const { container } = render(<VoiceOrb />);

    expect(container.querySelector('style')).toBeInTheDocument();
    expect(container.querySelectorAll('svg rect').length).toBeGreaterThan(0);
  });

  it('renders listening mode concentric rings', () => {
    const { container } = render(<VoiceOrb state="listening" size={48} />);

    const ringNodes = container.querySelectorAll('div[style*="vO-ring"]');
    expect(ringNodes.length).toBe(3);
  });

  it('renders speaking mode concentric rings', () => {
    const { container } = render(<VoiceOrb state="speaking" size={48} />);

    const ringNodes = container.querySelectorAll('div[style*="vO-ring"]');
    expect(ringNodes.length).toBe(3);
  });

  it('renders connecting spinner arcs', () => {
    const { container } = render(<VoiceOrb state="connecting" />);

    expect(
      container.querySelector('div[style*="vO-spin 1.5s linear infinite"]')
    ).toBeInTheDocument();
    expect(
      container.querySelector('div[style*="vO-spin-rev 2.2s linear infinite"]')
    ).toBeInTheDocument();
  });

  it('renders error icon as cross lines', () => {
    const { container } = render(<VoiceOrb state="error" />);

    expect(container.querySelectorAll('svg line').length).toBe(2);
    expect(container.querySelectorAll('svg rect').length).toBe(0);
  });

  it('reads dark class on initial render', () => {
    document.documentElement.classList.add('dark');

    const { container, unmount } = render(<VoiceOrb state="idle" />);

    expect(container.firstChild).toBeInTheDocument();
    unmount();
    document.documentElement.classList.remove('dark');
  });
});
