import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthenticatedImage } from '../useAuthenticatedImage';
import { authFetch } from '@/lib/apiClient';
import { isDirectlyLoadableUrl, joinBackendUrl } from '@/lib/backendUrl';

vi.mock('@/lib/apiClient', () => ({
  authFetch: vi.fn(),
}));

vi.mock('@/lib/backendUrl', () => ({
  isDirectlyLoadableUrl: vi.fn(),
  joinBackendUrl: vi.fn(),
}));

// Helper: a minimal Response-like object with arrayBuffer().
const makeOkResponse = (bytes = [1, 2, 3]) => ({
  ok: true,
  status: 200,
  arrayBuffer: vi.fn().mockResolvedValue(new Uint8Array(bytes).buffer),
});

describe('useAuthenticatedImage', () => {
  let createObjectURLSpy;
  let revokeObjectURLSpy;
  let fetchSpy;
  let urlCounter;

  beforeEach(() => {
    urlCounter = 0;
    createObjectURLSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockImplementation(() => `blob:mock-${++urlCounter}`);
    revokeObjectURLSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    fetchSpy = vi.spyOn(global, 'fetch').mockResolvedValue(makeOkResponse());

    joinBackendUrl.mockImplementation((p) => `http://backend/${p}`);
    isDirectlyLoadableUrl.mockReturnValue(false);
    authFetch.mockResolvedValue(makeOkResponse());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns idle state and does not fetch when streamPath is falsy', () => {
    const { result } = renderHook(() => useAuthenticatedImage(null));

    expect(result.current.blobUrl).toBeNull();
    expect(result.current.blob).toBeNull();
    expect(result.current.error).toBeNull();
    // Boolean(null) === false, so loading starts false.
    expect(result.current.loading).toBe(false);

    expect(authFetch).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('fetches a backend (non-direct) path via authFetch and exposes blobUrl/blob', async () => {
    const { result } = renderHook(() => useAuthenticatedImage('/api/files/img', 'image/png'));

    // loading starts true because streamPath is truthy.
    expect(result.current.loading).toBe(true);

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(isDirectlyLoadableUrl).toHaveBeenCalledWith('/api/files/img');
    expect(joinBackendUrl).toHaveBeenCalledWith('/api/files/img');
    expect(authFetch).toHaveBeenCalledTimes(1);
    expect(authFetch).toHaveBeenCalledWith('http://backend//api/files/img', {
      signal: expect.any(Object),
    });
    expect(fetchSpy).not.toHaveBeenCalled();

    expect(result.current.blobUrl).toBe('blob:mock-1');
    expect(result.current.blob).toBeInstanceOf(Blob);
    // mimeType was passed through to the Blob.
    expect(result.current.blob.type).toBe('image/png');
    expect(result.current.error).toBeNull();
    expect(createObjectURLSpy).toHaveBeenCalledTimes(1);
  });

  it('fetches a directly-loadable URL via plain fetch (no auth) and builds a typeless blob when no mimeType', async () => {
    isDirectlyLoadableUrl.mockReturnValue(true);

    const { result } = renderHook(() =>
      useAuthenticatedImage('https://cdn.example.com/pic.png'),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith('https://cdn.example.com/pic.png', {
      signal: expect.any(Object),
    });
    expect(authFetch).not.toHaveBeenCalled();
    expect(joinBackendUrl).not.toHaveBeenCalled();

    expect(result.current.blobUrl).toBe('blob:mock-1');
    expect(result.current.blob).toBeInstanceOf(Blob);
    // No mimeType -> Blob created with undefined options -> empty type.
    expect(result.current.blob.type).toBe('');
    expect(result.current.error).toBeNull();
  });

  it('sets error when the response is not ok', async () => {
    authFetch.mockResolvedValue({ ok: false, status: 404, arrayBuffer: vi.fn() });

    const { result } = renderHook(() => useAuthenticatedImage('/api/missing.png'));

    await waitFor(() => expect(result.current.error).toBe('HTTP 404'));

    expect(result.current.loading).toBe(false);
    expect(result.current.blobUrl).toBeNull();
    expect(result.current.blob).toBeNull();
    expect(createObjectURLSpy).not.toHaveBeenCalled();
  });

  it('sets error from the thrown error message when the fetch rejects', async () => {
    authFetch.mockRejectedValue(new Error('boom network'));

    const { result } = renderHook(() => useAuthenticatedImage('/api/x.png'));

    await waitFor(() => expect(result.current.error).toBe('boom network'));
    expect(result.current.loading).toBe(false);
  });

  it('falls back to the default error message when the rejection has no message', async () => {
    // Reject with a value lacking a `.message` to hit the `|| 'Failed to load image'` branch.
    authFetch.mockRejectedValue({});

    const { result } = renderHook(() => useAuthenticatedImage('/api/y.png'));

    await waitFor(() => expect(result.current.error).toBe('Failed to load image'));
    expect(result.current.loading).toBe(false);
  });

  it('aborts the in-flight request on unmount and revokes the object URL', async () => {
    const abortSpy = vi.spyOn(AbortController.prototype, 'abort');

    const { result, unmount } = renderHook(() => useAuthenticatedImage('/api/keep.png'));

    await waitFor(() => expect(result.current.blobUrl).toBe('blob:mock-1'));

    unmount();

    expect(abortSpy).toHaveBeenCalled();
    expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:mock-1');
  });

  it('does not commit success state when the request is aborted before arrayBuffer resolves', async () => {
    // Resolve arrayBuffer only after we have aborted via unmount so the
    // `if (signal.aborted) return;` early-return in the .then runs.
    let releaseArrayBuffer;
    const arrayBufferPromise = new Promise((resolve) => {
      releaseArrayBuffer = () => resolve(new Uint8Array([9]).buffer);
    });
    authFetch.mockResolvedValue({
      ok: true,
      status: 200,
      arrayBuffer: vi.fn().mockReturnValue(arrayBufferPromise),
    });

    const { result, unmount } = renderHook(() => useAuthenticatedImage('/api/slow.png'));

    // Wait for the fetch to have been issued.
    await waitFor(() => expect(authFetch).toHaveBeenCalled());

    unmount();
    releaseArrayBuffer();

    // Give the microtask queue a chance to run the post-await branch.
    await Promise.resolve();
    await Promise.resolve();

    // Aborted: no object URL was created and no success state committed.
    expect(createObjectURLSpy).not.toHaveBeenCalled();
    expect(result.current.blobUrl).toBeNull();
    expect(result.current.blob).toBeNull();
  });

  it('does not set error when the request is aborted before rejection is observed', async () => {
    let rejectFetch;
    authFetch.mockReturnValue(
      new Promise((_resolve, reject) => {
        rejectFetch = () => reject(new Error('late failure'));
      }),
    );

    const { result, unmount } = renderHook(() => useAuthenticatedImage('/api/late.png'));

    await waitFor(() => expect(authFetch).toHaveBeenCalled());

    unmount();
    rejectFetch();

    await Promise.resolve();
    await Promise.resolve();

    // Aborted before rejection observed -> error stays null.
    expect(result.current.error).toBeNull();
  });

  it('re-fetches and resets state when streamPath changes', async () => {
    const { result, rerender } = renderHook(
      ({ path }) => useAuthenticatedImage(path, 'image/jpeg'),
      { initialProps: { path: '/api/first.png' } },
    );

    await waitFor(() => expect(result.current.blobUrl).toBe('blob:mock-1'));
    expect(authFetch).toHaveBeenCalledTimes(1);

    rerender({ path: '/api/second.png' });

    // The previous object URL is revoked by cleanup before the new fetch resolves.
    expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:mock-1');

    await waitFor(() => expect(result.current.blobUrl).toBe('blob:mock-2'));
    expect(authFetch).toHaveBeenCalledTimes(2);
    expect(authFetch).toHaveBeenLastCalledWith('http://backend//api/second.png', {
      signal: expect.any(Object),
    });
  });
});
