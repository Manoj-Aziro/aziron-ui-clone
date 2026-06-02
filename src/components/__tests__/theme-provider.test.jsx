import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { THEME_STORAGE_KEY } from '@/constants';

import { ThemeProvider } from '../theme-provider';

vi.mock('next-themes', () => ({
  ThemeProvider: ({ children }) => <div data-testid="next-theme-provider">{children}</div>,
}));

describe('ThemeProvider', () => {
  it('does not force dark color scheme when persisted theme is not dark', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
    document.documentElement.style.colorScheme = '';

    render(
      <ThemeProvider>
        <div>Child</div>
      </ThemeProvider>
    );

    expect(document.documentElement.style.colorScheme).toBe('');
  });

  it('applies dark color scheme when persisted theme is dark', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');

    render(
      <ThemeProvider>
        <div>Child</div>
      </ThemeProvider>
    );

    expect(document.documentElement.style.colorScheme).toBe('dark');
  });
});
