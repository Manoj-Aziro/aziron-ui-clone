import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { createElement } from 'react';

import { StickToBottomContext } from '@/utils/stick-to-bottom-utils';
import { useStickToBottomContext } from '../use-stick-to-bottom';

describe('useStickToBottomContext', () => {
  it('returns the context value when used within a provider', () => {
    const contextValue = { scrollToBottom: () => {}, isAtBottom: true };
    const wrapper = ({ children }) =>
      createElement(StickToBottomContext.Provider, { value: contextValue }, children);

    const { result } = renderHook(() => useStickToBottomContext(), { wrapper });
    expect(result.current).toBe(contextValue);
  });

  it('throws a descriptive error when used outside a provider', () => {
    expect(() => renderHook(() => useStickToBottomContext())).toThrow(
      /must be used within a StickToBottom component/
    );
  });
});
