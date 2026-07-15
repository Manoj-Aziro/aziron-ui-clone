import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const themeState = vi.hoisted(() => ({
  resolvedTheme: 'light',
}));

vi.mock('next-themes', () => ({
  useTheme: () => themeState,
}));

import { ProviderIcon } from '../provider-icon';

describe('ProviderIcon', () => {
  beforeEach(() => {
    themeState.resolvedTheme = 'light';
  });

  it('renders anthropic icon for anthropic provider', () => {
    render(<ProviderIcon provider="anthropic" className="provider-size" />);

    const img = screen.getByRole('img', { name: 'Anthropic' });
    expect(img).toBeInTheDocument();
    expect(img).toHaveClass('provider-size');
  });

  it('renders light openai icon when resolved theme is not dark', () => {
    themeState.resolvedTheme = 'light';

    render(<ProviderIcon provider="openai" />);

    const img = screen.getByRole('img', { name: 'OpenAI' });
    expect(img).toBeInTheDocument();
    expect(img.getAttribute('src')).toContain('data:image/svg+xml');
    expect(img.getAttribute('src')).toContain('%230F172A');
  });

  it('renders dark openai icon when resolved theme includes dark', () => {
    themeState.resolvedTheme = 'graphite-dark';

    render(<ProviderIcon provider="openai" />);

    const img = screen.getByRole('img', { name: 'OpenAI' });
    expect(img).toBeInTheDocument();
    expect(img.getAttribute('src')).toContain('data:image/svg+xml');
    expect(img.getAttribute('src')).toContain("fill='white'");
  });

  it('renders a pointer mark for Cursor', () => {
    render(<ProviderIcon provider="cursor" className="provider-size" />);

    const icon = screen.getByLabelText('Cursor');
    expect(icon).toBeInTheDocument();
    expect(icon).toHaveClass('provider-size');
  });

  it('returns null when provider is unsupported', () => {
    const { container } = render(<ProviderIcon provider="other" />);
    expect(container.firstChild).toBeNull();
  });
});
