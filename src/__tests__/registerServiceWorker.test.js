import { beforeEach, describe, expect, it, vi } from 'vitest';

const workboxMocks = vi.hoisted(() => ({
  addEventListener: vi.fn(),
  register: vi.fn(),
  Workbox: vi.fn(),
}));

vi.mock('workbox-window', () => ({
  Workbox: workboxMocks.Workbox,
}));

import { registerReleaseServiceWorker, serviceWorkerUrlForBuild } from '@/registerServiceWorker';

describe('release service-worker registration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    workboxMocks.register.mockResolvedValue({ active: true });
    workboxMocks.Workbox.mockImplementation(function Workbox() {
      this.addEventListener = workboxMocks.addEventListener;
      this.register = workboxMocks.register;
    });
  });

  it('adds the encoded build number to the service-worker URL', () => {
    expect(serviceWorkerUrlForBuild('2026/07/13 release')).toBe(
      '/sw.js?v=2026%2F07%2F13%20release'
    );
  });

  it('registers immediately and reloads when an updated worker activates', async () => {
    const browserWindow = { location: { reload: vi.fn() } };

    await registerReleaseServiceWorker({ buildNumber: 'build-123', browserWindow });

    expect(workboxMocks.Workbox).toHaveBeenCalledWith('/sw.js?v=build-123', { scope: '/' });
    expect(workboxMocks.register).toHaveBeenCalledWith({ immediate: true });

    const activatedHandler = workboxMocks.addEventListener.mock.calls.find(
      ([eventName]) => eventName === 'activated'
    )?.[1];
    expect(activatedHandler).toBeTypeOf('function');

    activatedHandler({ isUpdate: true, isExternal: false });
    expect(browserWindow.location.reload).toHaveBeenCalledTimes(1);
  });
});
