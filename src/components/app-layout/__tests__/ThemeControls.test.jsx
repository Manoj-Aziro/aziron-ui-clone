import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const themeState = vi.hoisted(() => ({
  theme: 'system',
  systemTheme: 'light',
  setTheme: vi.fn(),
}));

const mocks = vi.hoisted(() => ({
  applyThemePreference: vi.fn(),
}));

vi.mock('next-themes', () => ({
  useTheme: () => themeState,
}));

vi.mock('@/lib/theme', () => ({
  applyThemePreference: (...args) => mocks.applyThemePreference(...args),
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

import ThemeControls from '../ThemeControls';

describe('ThemeControls', () => {
  beforeEach(() => {
    themeState.theme = 'system';
    themeState.systemTheme = 'light';
    themeState.setTheme = vi.fn();
    mocks.applyThemePreference.mockReset();
  });

  it('resolves dark mode from system theme and toggles to light', () => {
    themeState.theme = 'system';
    themeState.systemTheme = 'dark';

    render(<ThemeControls />);

    const button = screen.getByRole('button', { name: 'Switch to light mode' });
    fireEvent.click(button);

    expect(mocks.applyThemePreference).toHaveBeenCalledWith('light', themeState.setTheme);
  });

  it('resolves explicit dark variant and toggles to matching light color theme', () => {
    themeState.theme = 'graphite-dark';

    render(<ThemeControls className="theme-controls-x" />);

    expect(document.querySelector('.theme-controls-x')).toBeInTheDocument();

    const button = screen.getByRole('button', { name: 'Switch to light mode' });
    fireEvent.click(button);

    expect(mocks.applyThemePreference).toHaveBeenCalledWith('graphite', themeState.setTheme);
  });

  it('resolves system light mode and toggles to dark default', () => {
    themeState.theme = 'system';
    themeState.systemTheme = 'light';

    render(<ThemeControls />);

    const button = screen.getByRole('button', { name: 'Switch to dark mode' });
    fireEvent.click(button);

    expect(mocks.applyThemePreference).toHaveBeenCalledWith('dark', themeState.setTheme);
  });

  it('resolves light mode and toggles to dark variant for active color', () => {
    themeState.theme = 'orange';

    render(<ThemeControls />);

    const button = screen.getByRole('button', { name: 'Switch to dark mode' });
    fireEvent.click(button);

    expect(mocks.applyThemePreference).toHaveBeenCalledWith('orange-dark', themeState.setTheme);
  });

  it('falls back to default color mapping when theme is unknown', () => {
    themeState.theme = 'unknown-theme';

    render(<ThemeControls />);

    fireEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }));
    expect(mocks.applyThemePreference).toHaveBeenCalledWith('dark', themeState.setTheme);
  });

  it('evaluates default color fallback branch when current color is falsy', async () => {
    vi.resetModules();

    const dynamicSetTheme = vi.fn();
    const dynamicApplyThemePreference = vi.fn();

    vi.doMock('next-themes', () => ({
      useTheme: () => ({
        theme: 'unknown-theme',
        systemTheme: 'light',
        setTheme: dynamicSetTheme,
      }),
    }));

    vi.doMock('@/constants/theme-options', () => ({
      THEME_COLORS: [],
      DEFAULT_COLOR_ID: '',
      getThemeForSelection: (colorId, mode) => `${colorId}:${mode}`,
    }));

    vi.doMock('@/lib/theme', () => ({
      applyThemePreference: (...args) => dynamicApplyThemePreference(...args),
    }));

    vi.doMock('@/components/ui/button', () => ({
      Button: ({ children, ...props }) => <button {...props}>{children}</button>,
    }));

    const { default: DynamicThemeControls } = await import('../ThemeControls');

    render(<DynamicThemeControls />);

    fireEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }));
    expect(dynamicApplyThemePreference).toHaveBeenCalledWith(':dark', dynamicSetTheme);
  });
});
