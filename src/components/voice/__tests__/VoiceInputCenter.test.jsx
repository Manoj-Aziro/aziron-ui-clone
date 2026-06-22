import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import VoiceInputCenter from '../VoiceInputCenter';

describe('VoiceInputCenter', () => {
  it('renders inactive state with reduced opacity and no animation', () => {
    const { container } = render(<VoiceInputCenter state="idle" />);

    const wrapper = container.firstChild;
    expect(wrapper).toHaveStyle({ opacity: '0.45' });

    const wave1 = container.querySelector('.wave1');
    expect(wave1).toHaveStyle({ animation: 'none' });
  });

  it('renders active listening state with animated waves', () => {
    const { container } = render(<VoiceInputCenter state="listening" />);

    const wrapper = container.firstChild;
    expect(wrapper).toHaveStyle({ opacity: '0.88' });

    const wave1 = container.querySelector('.wave1');
    const wave2 = container.querySelector('.wave2');
    const wave3 = container.querySelector('.wave3');

    expect(wave1?.getAttribute('style')).toContain('drift 5.6s linear infinite');
    expect(wave2?.getAttribute('style')).toContain('reverse');
    expect(wave3?.getAttribute('style')).toContain('drift 6.8s linear infinite');
  });

  it('uses state-scoped gradient and error color mapping', () => {
    const { container } = render(<VoiceInputCenter state="error" />);

    const gradient = container.querySelector('linearGradient');
    expect(gradient).toHaveAttribute('id', 'voice-wave-gradient-error');

    const stops = container.querySelectorAll('stop');
    expect(stops[2]).toHaveAttribute('stop-color', '#f87171');
  });
});
