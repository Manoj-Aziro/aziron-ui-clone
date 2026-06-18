import { renderHook } from '@testing-library/react';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';

import { StickToBottomContext } from '@/utils/stick-to-bottom-utils';
import { useStickToBottomContext } from '../use-stick-to-bottom';

describe('useStickToBottomContext', () => {
  it('returns the provided context value when used within a provider', () => {
    const contextValue = {
      isAtBottom: true,
      scrollToBottom: () => {},
      scrollRef: { current: null },
    };

    const wrapper = ({ children }) =>
      createElement(StickToBottomContext.Provider, { value: contextValue }, children);

    const { result } = renderHook(() => useStickToBottomContext(), { wrapper });

    expect(result.current).toBe(contextValue);
    expect(result.current.isAtBottom).toBe(true);
    expect(typeof result.current.scrollToBottom).toBe('function');
  });

  it('throws an error when used outside of a StickToBottom component', () => {
    expect(() => renderHook(() => useStickToBottomContext())).toThrow(
      'use-stick-to-bottom component context must be used within a StickToBottom component'
    );
  });

  it('throws when the context value is explicitly null', () => {
    const wrapper = ({ children }) =>
      createElement(StickToBottomContext.Provider, { value: null }, children);

    expect(() => renderHook(() => useStickToBottomContext(), { wrapper })).toThrow(
      /must be used within a StickToBottom component/
    );
  });
});
