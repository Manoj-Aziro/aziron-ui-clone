import { describe, it, expect, vi } from 'vitest';

const { apiClientMock } = vi.hoisted(() => ({
  apiClientMock: { get: vi.fn(), post: vi.fn() },
}));

vi.mock('@/lib/apiClient', () => ({ default: apiClientMock }));

import interviewApiClient, { setInterviewApiClientStore } from '../interviewApiClient';

describe('interviewApiClient', () => {
  it('default export is the underlying apiClient', () => {
    expect(interviewApiClient).toBe(apiClientMock);
  });

  it('setInterviewApiClientStore is a no-op that accepts a store and returns undefined', () => {
    expect(setInterviewApiClientStore({ dispatch: vi.fn() })).toBeUndefined();
    expect(() => setInterviewApiClientStore(null)).not.toThrow();
    expect(() => setInterviewApiClientStore(undefined)).not.toThrow();
  });
});
