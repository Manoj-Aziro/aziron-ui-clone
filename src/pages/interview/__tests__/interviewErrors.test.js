import { describe, expect, it } from 'vitest';

import { apiErrorMessage } from '../interviewErrors';

describe('apiErrorMessage', () => {
  it.each([
    [
      'prefers response.data.message',
      { response: { data: { message: 'svr message' } }, message: 'axios' },
      'fb',
      'svr message',
    ],
    [
      'falls back to response.data.error',
      { response: { data: { error: 'svr error' } }, message: 'axios' },
      'fb',
      'svr error',
    ],
    ['falls back to error.message', { message: 'axios message' }, 'fb', 'axios message'],
    ['uses fallback when nothing present', {}, 'fallback text', 'fallback text'],
    ['handles null error', null, 'fallback text', 'fallback text'],
    ['handles undefined error', undefined, 'fb', 'fb'],
    ['handles empty data object', { response: { data: {} } }, 'fb', 'fb'],
  ])('%s', (_label, error, fallback, expected) => {
    expect(apiErrorMessage(error, fallback)).toBe(expected);
  });

  it('prefers message over error when both present', () => {
    const error = { response: { data: { message: 'm', error: 'e' } } };
    expect(apiErrorMessage(error, 'fb')).toBe('m');
  });
});
