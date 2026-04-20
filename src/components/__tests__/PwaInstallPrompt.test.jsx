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

describe('PwaInstallPrompt', () => {
  beforeEach(() => {
    window.localStorage.clear();
    Object.defineProperty(window.navigator, 'standalone', {
      configurable: true,
      value: false,
    });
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

  it('dismisses prompt and persists dismissal timestamp', async () => {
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
});
