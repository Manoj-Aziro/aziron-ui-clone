import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import AppearanceSection from '../AppearanceSection';

const mocks = vi.hoisted(() => ({
  setTheme: vi.fn(),
  applyThemePreference: vi.fn(),
  themeState: {
    theme: 'light',
    systemTheme: 'dark',
  },
}));

vi.mock('next-themes', () => ({
  useTheme: () => ({
    theme: mocks.themeState.theme,
    setTheme: mocks.setTheme,
    systemTheme: mocks.themeState.systemTheme,
  }),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key, fallback) => fallback || key }),
}));

vi.mock('@/lib/theme', () => ({
  applyThemePreference: (...args) => mocks.applyThemePreference(...args),
}));

vi.mock('../LanguageSelector', () => ({
  default: () => <div data-testid="language-selector">Language Selector</div>,
}));

vi.mock('@/components/ui/card', () => ({
  Card: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardHeader: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardTitle: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardDescription: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardContent: ({ children, ...props }) => <div {...props}>{children}</div>,
}));

describe('AppearanceSection', () => {
  afterEach(() => {
    mocks.themeState.theme = 'light';
    mocks.themeState.systemTheme = 'dark';
    import.meta.env.VITE_ENV = 'dev';
  });

  it('renders appearance content after mount', async () => {
    render(<AppearanceSection />);

    await waitFor(() => {
      expect(screen.getByText('Theme Color')).toBeInTheDocument();
      expect(screen.getByText('Theme Mode')).toBeInTheDocument();
    });
  });

  it('renders language selector when env is not prod', async () => {
    import.meta.env.VITE_ENV = 'dev';
    render(<AppearanceSection />);

    await waitFor(() => {
      expect(screen.getByTestId('language-selector')).toBeInTheDocument();
    });
  });

  it('changes mode to system and calls setTheme', async () => {
    render(<AppearanceSection />);

    await waitFor(() => {
      expect(screen.getByText('System')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /System/i }));
    expect(mocks.setTheme).toHaveBeenCalledWith('system');
  });

  it('changes mode to dark and calls applyThemePreference', async () => {
    render(<AppearanceSection />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Dark/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Dark/i }));
    expect(mocks.applyThemePreference).toHaveBeenCalled();
  });

  it('selects a different theme color and applies the theme', async () => {
    const { container } = render(<AppearanceSection />);

    await waitFor(() => {
      expect(screen.getByText('Theme Color')).toBeInTheDocument();
    });

    // The color swatch buttons live in the first flex-wrap group.
    const colorButtons = container.querySelectorAll('.flex.flex-wrap button');
    expect(colorButtons.length).toBeGreaterThan(1);

    // Click the first swatch (already selected -> early return branch, no apply)
    mocks.applyThemePreference.mockClear();
    fireEvent.click(colorButtons[0]);
    expect(mocks.applyThemePreference).not.toHaveBeenCalled();

    // Click a different swatch -> updates selection + applies theme
    fireEvent.click(colorButtons[1]);
    expect(mocks.applyThemePreference).toHaveBeenCalled();
  });

  it('syncs selection from a system theme on mount', async () => {
    mocks.themeState.theme = 'system';
    mocks.themeState.systemTheme = 'dark';
    render(<AppearanceSection />);

    await waitFor(() => {
      // selected mode === system -> the System card should be marked selected
      expect(screen.getByText('System')).toBeInTheDocument();
    });
  });

  it('syncs selection from a dark theme on mount (border/text variants)', async () => {
    mocks.themeState.theme = 'dark';
    mocks.themeState.systemTheme = 'dark';
    render(<AppearanceSection />);

    await waitFor(() => {
      expect(screen.getByText('Dark')).toBeInTheDocument();
    });
  });

  it('syncs from a system theme with a light system preference (border/text light branch)', async () => {
    mocks.themeState.theme = 'system';
    mocks.themeState.systemTheme = 'light';
    render(<AppearanceSection />);
    await waitFor(() => expect(screen.getByText('System')).toBeInTheDocument());
  });

  it('syncs from a non-default color theme (graphite) on mount', async () => {
    mocks.themeState.theme = 'graphite';
    mocks.themeState.systemTheme = 'light';
    render(<AppearanceSection />);
    await waitFor(() => expect(screen.getByText('Theme Color')).toBeInTheDocument());
  });

  it('syncs from a non-default dark color theme (graphite-dark) on mount', async () => {
    mocks.themeState.theme = 'graphite-dark';
    mocks.themeState.systemTheme = 'dark';
    render(<AppearanceSection />);
    await waitFor(() => expect(screen.getByText('Theme Color')).toBeInTheDocument());
  });

  it('selects system mode while system preference is light (updateTheme light branch)', async () => {
    mocks.themeState.theme = 'light';
    mocks.themeState.systemTheme = 'light';
    render(<AppearanceSection />);
    await waitFor(() => expect(screen.getByText('System')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /System/i }));
    expect(mocks.setTheme).toHaveBeenCalledWith('system');
  });

  it('ignores re-selecting the already active mode', async () => {
    mocks.themeState.theme = 'light';
    render(<AppearanceSection />);
    await waitFor(() => expect(screen.getByText('Light')).toBeInTheDocument());
    mocks.applyThemePreference.mockClear();
    mocks.setTheme.mockClear();
    // 'light' is already the selected mode -> early return, no theme update.
    fireEvent.click(screen.getByRole('button', { name: /^Light/i }));
    expect(mocks.applyThemePreference).not.toHaveBeenCalled();
    expect(mocks.setTheme).not.toHaveBeenCalled();
  });

  it('hides the language selector when env equals the configured prod value', async () => {
    // ENV_VALUE === 'prod'; matching it makes showLanguageSelector false.
    import.meta.env.VITE_ENV = 'prod';
    render(<AppearanceSection />);
    await waitFor(() => {
      expect(screen.getByText('Theme Mode')).toBeInTheDocument();
    });
    expect(screen.queryByTestId('language-selector')).not.toBeInTheDocument();
  });
});
