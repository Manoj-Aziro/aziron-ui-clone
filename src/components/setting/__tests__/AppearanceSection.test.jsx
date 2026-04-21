import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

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
});
