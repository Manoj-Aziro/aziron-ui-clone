import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import React from 'react';

import { usePwaDismissal } from '../usePwaDismissal';
import { handleError as mockHandleError } from '@/lib/pwa-idb';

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
      mockGetDismissalState.mockImplementation(() => new Promise(() => {})); // Never resolves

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

  describe('populated query data', () => {
    it('exposes the persisted dismissal values once the query resolves', async () => {
      mockGetDismissalState.mockResolvedValue({
        dismissedAt: 12345,
        permanentlyDismissed: true,
      });

      const { result } = renderHook(() => usePwaDismissal(), { wrapper });

      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(result.current.dismissedAt).toBe(12345);
      expect(result.current.permanentlyDismissed).toBe(true);
      expect(result.current.isError).toBe(false);
    });
  });

  describe('optimistic updates', () => {
    it('optimistically updates the cache when temporarily dismissing', async () => {
      mockGetDismissalState.mockResolvedValue({
        dismissedAt: 0,
        permanentlyDismissed: false,
      });

      const { result } = renderHook(() => usePwaDismissal(), { wrapper });
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      await result.current.dismissTemporarily();

      await waitFor(() => expect(result.current.dismissedAt).toBeGreaterThan(0));
      expect(result.current.permanentlyDismissed).toBe(false);
    });

    it('optimistically marks the cache as permanently dismissed', async () => {
      mockGetDismissalState.mockResolvedValue({
        dismissedAt: 0,
        permanentlyDismissed: false,
      });

      const { result } = renderHook(() => usePwaDismissal(), { wrapper });
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      await result.current.dismissPermanently();

      await waitFor(() => expect(result.current.permanentlyDismissed).toBe(true));
      expect(result.current.dismissedAt).toBeGreaterThan(0);
    });

    it('optimistically resets the cache to defaults when clearing', async () => {
      mockGetDismissalState.mockResolvedValue({
        dismissedAt: 999,
        permanentlyDismissed: true,
      });

      const { result } = renderHook(() => usePwaDismissal(), { wrapper });
      await waitFor(() => expect(result.current.permanentlyDismissed).toBe(true));

      await result.current.clearDismissal();

      await waitFor(() => expect(result.current.permanentlyDismissed).toBe(false));
      expect(result.current.dismissedAt).toBe(0);
    });
  });

  describe('error handling', () => {
    it('invokes handleError when dismissTemporarily fails', async () => {
      mockSetDismissedAt.mockRejectedValue(new Error('idb fail'));

      const { result } = renderHook(() => usePwaDismissal(), { wrapper });
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      await expect(result.current.dismissTemporarily()).rejects.toThrow('idb fail');
      await waitFor(() => expect(mockHandleError).toHaveBeenCalled());
    });

    it('invokes handleError when dismissPermanently fails', async () => {
      mockSetPermanentlyDismissed.mockRejectedValue(new Error('perm fail'));

      const { result } = renderHook(() => usePwaDismissal(), { wrapper });
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      await expect(result.current.dismissPermanently()).rejects.toThrow('perm fail');
      await waitFor(() => expect(mockHandleError).toHaveBeenCalled());
    });

    it('invokes handleError when clearDismissal fails', async () => {
      mockClearDismissalState.mockRejectedValue(new Error('clear fail'));

      const { result } = renderHook(() => usePwaDismissal(), { wrapper });
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      await expect(result.current.clearDismissal()).rejects.toThrow('clear fail');
      await waitFor(() => expect(mockHandleError).toHaveBeenCalled());
    });

    it('reports isError when the initial query rejects', async () => {
      mockGetDismissalState.mockRejectedValue(new Error('load fail'));

      const { result } = renderHook(() => usePwaDismissal(), { wrapper });

      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(result.current.dismissedAt).toBe(0);
      expect(result.current.permanentlyDismissed).toBe(false);
    });
  });
});
