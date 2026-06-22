import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { ThemeToggle } from '../theme-toggle';
import { applyThemePreference } from '@/lib/theme';
import { useTheme } from 'next-themes';

vi.mock('next-themes', () => ({
  useTheme: vi.fn(),
}));

vi.mock('@/lib/theme', () => ({
  applyThemePreference: vi.fn(),
}));

// Use a small, controlled set of variants so test assertions are predictable
vi.mock('@/constants/theme-options', () => ({
  THEME_VARIANTS: [
    { theme: 'light', label: 'Light', icon: () => <span data-testid="icon-light" /> },
    { theme: 'dark', label: 'Dark', icon: () => <span data-testid="icon-dark" /> },
    { theme: 'graphite', label: 'Graphite', icon: () => <span data-testid="icon-graphite" /> },
  ],
}));

describe('ThemeToggle', () => {
  let mockSetTheme;

  beforeEach(() => {
    vi.clearAllMocks();
    mockSetTheme = vi.fn();
    useTheme.mockReturnValue({ setTheme: mockSetTheme });
  });

  describe('trigger button', () => {
    it('renders the toggle button with an accessible label', () => {
      render(<ThemeToggle />);
      expect(screen.getByRole('button', { name: /toggle theme/i })).toBeInTheDocument();
    });

    it('does not show theme options before the button is clicked', () => {
      render(<ThemeToggle />);
      expect(screen.queryByText('Light')).not.toBeInTheDocument();
      expect(screen.queryByText('Dark')).not.toBeInTheDocument();
    });
  });

  describe('dropdown', () => {
    it('opens the dropdown and shows all theme variants on click', async () => {
      const user = userEvent.setup();
      render(<ThemeToggle />);

      await user.click(screen.getByRole('button', { name: /toggle theme/i }));

      expect(screen.getByText('Light')).toBeInTheDocument();
      expect(screen.getByText('Dark')).toBeInTheDocument();
      expect(screen.getByText('Graphite')).toBeInTheDocument();
    });

    it('renders an icon for each theme variant inside the dropdown', async () => {
      const user = userEvent.setup();
      render(<ThemeToggle />);

      await user.click(screen.getByRole('button', { name: /toggle theme/i }));

      expect(screen.getByTestId('icon-light')).toBeInTheDocument();
      expect(screen.getByTestId('icon-dark')).toBeInTheDocument();
      expect(screen.getByTestId('icon-graphite')).toBeInTheDocument();
    });
  });

  describe('theme selection', () => {
    it('calls applyThemePreference with "dark" and setTheme when Dark is selected', async () => {
      const user = userEvent.setup();
      render(<ThemeToggle />);

      await user.click(screen.getByRole('button', { name: /toggle theme/i }));
      await user.click(screen.getByText('Dark'));

      expect(applyThemePreference).toHaveBeenCalledWith('dark', mockSetTheme);
    });

    it('calls applyThemePreference with "light" and setTheme when Light is selected', async () => {
      const user = userEvent.setup();
      render(<ThemeToggle />);

      await user.click(screen.getByRole('button', { name: /toggle theme/i }));
      await user.click(screen.getByText('Light'));

      expect(applyThemePreference).toHaveBeenCalledWith('light', mockSetTheme);
    });

    it('calls applyThemePreference with "graphite" and setTheme when Graphite is selected', async () => {
      const user = userEvent.setup();
      render(<ThemeToggle />);

      await user.click(screen.getByRole('button', { name: /toggle theme/i }));
      await user.click(screen.getByText('Graphite'));

      expect(applyThemePreference).toHaveBeenCalledWith('graphite', mockSetTheme);
    });

    it('calls applyThemePreference exactly once per selection', async () => {
      const user = userEvent.setup();
      render(<ThemeToggle />);

      await user.click(screen.getByRole('button', { name: /toggle theme/i }));
      await user.click(screen.getByText('Dark'));

      expect(applyThemePreference).toHaveBeenCalledTimes(1);
    });
  });
});
