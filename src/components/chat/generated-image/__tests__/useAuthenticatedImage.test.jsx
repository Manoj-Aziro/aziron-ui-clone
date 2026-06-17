import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

let MOCK_STATE = { auth: { token: 'tok-1' } };

vi.mock('react-redux', () => ({
  useSelector: (sel) => sel(MOCK_STATE),
}));

vi.mock('@/lib/backendUrl', () => ({
  joinBackendUrl: (p) => `http://api${p}`,
}));

import { useAuthenticatedImage } from '../useAuthenticatedImage';

describe('useAuthenticatedImage', () => {
  beforeEach(() => {
    MOCK_STATE = { auth: { token: 'tok-1' } };
    global.URL.createObjectURL = vi.fn(() => 'blob:obj');
    global.URL.revokeObjectURL = vi.fn();
  });

  it('returns idle state with no streamPath', () => {
    const { result } = renderHook(() => useAuthenticatedImage(null));
    expect(result.current.loading).toBe(false);
    expect(result.current.blobUrl).toBeNull();
  });

  it('fetches and exposes a blob url on success', async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(4)) })
    );

    const { result } = renderHook(() => useAuthenticatedImage('/stream', 'image/png'));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(global.fetch).toHaveBeenCalledWith(
      'http://api/stream',
      expect.objectContaining({ headers: { Authorization: 'Bearer tok-1' } })
    );
    expect(result.current.blobUrl).toBe('blob:obj');
    expect(result.current.error).toBeNull();
  });

  it('sets error when fetch is not ok', async () => {
    global.fetch = vi.fn(() => Promise.resolve({ ok: false, status: 404 }));

    const { result } = renderHook(() => useAuthenticatedImage('/missing'));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('HTTP 404');
    expect(result.current.blobUrl).toBeNull();
  });

  it('omits auth header when no token', async () => {
    MOCK_STATE = { auth: {} };
    global.fetch = vi.fn(() =>
      Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(2)) })
    );

    const { result } = renderHook(() => useAuthenticatedImage('/s'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(global.fetch).toHaveBeenCalledWith('http://api/s', { headers: {} });
  });

  it('revokes object url on unmount', async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(2)) })
    );
    const { result, unmount } = renderHook(() => useAuthenticatedImage('/s'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    unmount();
    expect(global.URL.revokeObjectURL).toHaveBeenCalled();
  });
});
