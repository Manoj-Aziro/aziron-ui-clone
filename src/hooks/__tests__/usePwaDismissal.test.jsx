import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import React from 'react';

import { usePwaDismissal } from '../usePwaDismissal';

// Mock the pwa-idb module
const mockGetDismissalState = vi.fn();
const mockSetDismissedAt = vi.fn();
const mockSetPermanentlyDismissed = vi.fn();
const mockClearDismissalState = vi.fn();

vi.mock('@/lib/pwa-idb', () => ({
  getDismissalState: () => mockGetDismissalState(),
  setDismissedAt: (timestamp) => mockSetDismissedAt(timestamp),
  setPermanentlyDismissed: (value) => mockSetPermanentlyDismissed(value),
  clearDismissalState: () => mockClearDismissalState(),
  handleError: vi.fn(),
}));

const createTestQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
      },
      mutations: {
        retry: false,
      },
    },
  });

let queryClient;

const wrapper = ({ children }) =>
  React.createElement(QueryClientProvider, { client: queryClient }, children);

describe('usePwaDismissal', () => {
  beforeEach(() => {
    queryClient = createTestQueryClient();
    vi.clearAllMocks();
    // Default: no dismissal state
    mockGetDismissalState.mockResolvedValue({
      dismissedAt: 0,
      permanentlyDismissed: false,
    });
    mockSetDismissedAt.mockResolvedValue(undefined);
    mockSetPermanentlyDismissed.mockResolvedValue(undefined);
    mockClearDismissalState.mockResolvedValue(undefined);
  });

  describe('Initial state', () => {
    it('returns default state', () => {
      mockGetDismissalState.mockImplementation(() => new Promise(() => { })); // Never resolves

      const { result } = renderHook(() => usePwaDismissal(), { wrapper });

      expect(result.current.dismissedAt).toBe(0);
      expect(result.current.permanentlyDismissed).toBe(false);
    });

    it('calls getDismissalState on mount', async () => {
      renderHook(() => usePwaDismissal(), { wrapper });

      await waitFor(() => expect(mockGetDismissalState).toHaveBeenCalledTimes(1));
    });
  });

  describe('dismissTemporarily', () => {
    it('saves timestamp to IndexedDB', async () => {
      const { result } = renderHook(() => usePwaDismissal(), { wrapper });

      await result.current.dismissTemporarily();

      expect(mockSetDismissedAt).toHaveBeenCalledTimes(1);
      expect(typeof mockSetDismissedAt.mock.calls[0][0]).toBe('number');
    });
  });

  describe('dismissPermanently', () => {
    it('saves permanent dismissal to IndexedDB', async () => {
      const { result } = renderHook(() => usePwaDismissal(), { wrapper });

      await result.current.dismissPermanently();

      expect(mockSetPermanentlyDismissed).toHaveBeenCalledTimes(1);
      expect(mockSetPermanentlyDismissed).toHaveBeenCalledWith(true);
    });
  });

  describe('clearDismissal', () => {
    it('clears all dismissal state from IndexedDB', async () => {
      const { result } = renderHook(() => usePwaDismissal(), { wrapper });

      await result.current.clearDismissal();

      expect(mockClearDismissalState).toHaveBeenCalledTimes(1);
    });
  });
});
