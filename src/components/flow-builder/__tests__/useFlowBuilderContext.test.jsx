import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useFlowBuilderContext } from '../useFlowBuilderContext';
import { FlowBuilderContext } from '../FlowBuilderContext';

describe('useFlowBuilderContext', () => {
  it('returns null when used outside a provider', () => {
    const { result } = renderHook(() => useFlowBuilderContext());
    expect(result.current).toBeNull();
  });

  it('returns the provided context value', () => {
    const value = { onSave: () => {}, pageMode: 'edit' };
    const wrapper = ({ children }) => (
      <FlowBuilderContext.Provider value={value}>{children}</FlowBuilderContext.Provider>
    );
    const { result } = renderHook(() => useFlowBuilderContext(), { wrapper });
    expect(result.current).toBe(value);
  });
});
