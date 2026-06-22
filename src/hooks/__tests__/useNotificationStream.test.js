import { describe, expect, it, vi } from 'vitest';

import { buildNotificationStreamUrl } from '@/hooks/useNotificationStream';

// vi.mock is hoisted above the static import above, so the mock still applies.
// (A previous dynamic `await import()` here intermittently timed out under
// parallel load — a static import is deterministic and avoids that race.)
vi.mock('@/lib/backendUrl', () => ({
  getBackendBaseUrl: () => 'https://api.example.test',
  joinBackendUrl: (path, baseUrl) => new URL(path, `${baseUrl}/`).toString(),
}));

describe('useNotificationStream', () => {
  it('builds a notification stream URL without embedding the auth token', () => {
    expect(buildNotificationStreamUrl()).toBe(
      'https://api.example.test/api/v1/notifications/stream'
    );
    expect(buildNotificationStreamUrl()).not.toContain('token=');
  });
});
