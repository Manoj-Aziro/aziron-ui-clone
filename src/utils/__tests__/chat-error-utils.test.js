import { describe, expect, it, vi } from 'vitest';

const mockGetErrorMessage = vi.fn();

vi.mock('@/lib/getErrorMessage', () => ({
  getErrorMessage: (...args) => mockGetErrorMessage(...args),
}));

import { extractErrorMessage, isAbortError } from '../chat-error-utils';

describe('chat-error-utils', () => {
  it('detects abort errors across known shapes', () => {
    expect(isAbortError(null)).toBe(false);
    expect(isAbortError({ name: 'AbortError' })).toBe(true);
    expect(isAbortError({ code: 20 })).toBe(true);
    expect(isAbortError({ message: 'Request was aborted by user' })).toBe(true);
    expect(isAbortError({ message: 'Different failure' })).toBe(false);
  });

  it('extracts direct messages and fallback helper output', () => {
    mockGetErrorMessage.mockReturnValue('from-helper');

    expect(extractErrorMessage(null, 'fallback')).toBe('fallback');
    expect(extractErrorMessage({ name: 'AbortError' })).toBeNull();

    expect(extractErrorMessage({ response: { data: { message: 'm1' } } })).toBe('m1');
    expect(extractErrorMessage({ response: { data: { error: 'm2' } } })).toBe('m2');
    expect(extractErrorMessage({ message: 'm3' })).toBe('m3');

    expect(extractErrorMessage({ response: { data: { detail: 'x' } } }, 'fallback')).toBe(
      'from-helper'
    );
    expect(mockGetErrorMessage).toHaveBeenCalledWith({ detail: 'x' }, 'fallback');
  });
});
