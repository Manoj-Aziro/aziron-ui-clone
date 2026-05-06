import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/backendUrl', () => ({
  getBackendBaseUrl: () => 'https://api.example.test',
  joinBackendUrl: (path, baseUrl) => new URL(path, `${baseUrl}/`).toString(),
}));

describe('useNotificationStream', () => {
  it('builds a notification stream URL without embedding the auth token', async () => {
    const { buildNotificationStreamUrl } = await import('@/hooks/useNotificationStream');

    expect(buildNotificationStreamUrl()).toBe(
      'https://api.example.test/api/v1/notifications/stream'
    );
    expect(buildNotificationStreamUrl()).not.toContain('token=');
  });
});
