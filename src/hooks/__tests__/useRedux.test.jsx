import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useDispatch, useSelector } from 'react-redux';

import { useAppDispatch, useAppSelector } from '../useRedux';

vi.mock('react-redux', () => ({
  useDispatch: vi.fn(),
  useSelector: vi.fn(),
}));

describe('useRedux wrappers', () => {
  it('useAppDispatch proxies react-redux useDispatch', () => {
    const dispatch = vi.fn();
    vi.mocked(useDispatch).mockReturnValue(dispatch);

    const { result } = renderHook(() => useAppDispatch());

    expect(result.current).toBe(dispatch);
  });

  it('useAppSelector exports the same selector hook reference', () => {
    expect(useAppSelector).toBe(useSelector);
  });
});
