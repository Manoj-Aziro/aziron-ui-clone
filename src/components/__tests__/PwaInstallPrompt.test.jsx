import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PwaInstallPrompt } from '../PwaInstallPrompt';

const toastSuccessMock = vi.fn();
const toastErrorMock = vi.fn();

vi.mock('sonner', () => ({
  toast: {
    success: (...args) => toastSuccessMock(...args),
    error: (...args) => toastErrorMock(...args),
  },
}));

const mockUserAgent = (userAgent) => {
  Object.defineProperty(window.navigator, 'userAgent', {
    configurable: true,
    value: userAgent,
  });
};

describe('PwaInstallPrompt', () => {
  beforeEach(() => {
    window.localStorage.clear();
    Object.defineProperty(window.navigator, 'standalone', {
      configurable: true,
      value: false,
    });
    // Reset to desktop user agent by default
    mockUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36');
  });

  it('shows native install UI after beforeinstallprompt and handles install click', async () => {
    const user = userEvent.setup();
    const promptMock = vi.fn().mockResolvedValue(undefined);

    render(<PwaInstallPrompt />);

    const event = new Event('beforeinstallprompt');
    event.preventDefault = vi.fn();
    event.prompt = promptMock;
    event.userChoice = Promise.resolve({ outcome: 'accepted' });

    act(() => {
      window.dispatchEvent(event);
    });

    expect(await screen.findByText('Install Aziron app')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Install app' }));

    expect(promptMock).toHaveBeenCalledTimes(1);
  });

  it('dismisses prompt and persists timestamp on mobile devices', async () => {
    mockUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15');
    const user = userEvent.setup();

    render(<PwaInstallPrompt />);

    const event = new Event('beforeinstallprompt');
    event.preventDefault = vi.fn();
    event.prompt = vi.fn().mockResolvedValue(undefined);
    event.userChoice = Promise.resolve({ outcome: 'dismissed' });

    act(() => {
      window.dispatchEvent(event);
    });

    await user.click(await screen.findByRole('button', { name: 'Dismiss install prompt' }));

    expect(window.localStorage.getItem('aziron:pwa-install-dismissed-at')).toBeTruthy();
  });

  it('dismisses prompt and persists permanent dismissal on non-mobile devices', async () => {
    mockUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36');
    const user = userEvent.setup();

    render(<PwaInstallPrompt />);

    const event = new Event('beforeinstallprompt');
    event.preventDefault = vi.fn();
    event.prompt = vi.fn().mockResolvedValue(undefined);
    event.userChoice = Promise.resolve({ outcome: 'dismissed' });

    act(() => {
      window.dispatchEvent(event);
    });

    await user.click(await screen.findByRole('button', { name: 'Dismiss install prompt' }));

    expect(window.localStorage.getItem('aziron:pwa-install-dismissed-permanently')).toBe('true');
  });
});
