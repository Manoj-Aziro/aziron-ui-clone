import { describe, expect, it, vi, beforeEach } from 'vitest';

const { useDispatchMock, useSelectorMock } = vi.hoisted(() => ({
  useDispatchMock: vi.fn(),
  useSelectorMock: vi.fn(),
}));

vi.mock('react-redux', () => ({
  useDispatch: useDispatchMock,
  useSelector: useSelectorMock,
}));

import { useAppDispatch, useAppSelector } from '../useRedux';

describe('useRedux helpers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('useAppDispatch delegates to react-redux useDispatch', () => {
    const dispatch = vi.fn();
    useDispatchMock.mockReturnValue(dispatch);

    expect(useAppDispatch()).toBe(dispatch);
    expect(useDispatchMock).toHaveBeenCalledTimes(1);
  });

  it('useAppSelector is the react-redux useSelector', () => {
    expect(useAppSelector).toBe(useSelectorMock);

    const selector = (s) => s.value;
    useSelectorMock.mockReturnValue(42);
    expect(useAppSelector(selector)).toBe(42);
    expect(useSelectorMock).toHaveBeenCalledWith(selector);
  });
});
