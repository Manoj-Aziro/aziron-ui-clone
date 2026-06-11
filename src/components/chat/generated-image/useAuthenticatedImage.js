import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { joinBackendUrl } from '@/lib/backendUrl';

/**
 * Fetches an image that lives behind an authenticated backend path (e.g. an
 * agent file `stream_url`) and exposes it as an object URL. Mirrors the
 * fetch+blob+revoke pattern used by KHubDocViewer. Returns { blobUrl, loading, error }.
 */
export function useAuthenticatedImage(streamPath, mimeType) {
  const token = useSelector((state) => state.auth?.token);
  const [blobUrl, setBlobUrl] = useState(null);
  const [blob, setBlob] = useState(null);
  const [loading, setLoading] = useState(Boolean(streamPath));
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!streamPath) {
      // Initial `loading` already reflects the no-path case; nothing to fetch.
      return undefined;
    }

    let objectUrl = null;
    let cancelled = false;

    // Reset request state when the source changes, then fetch.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError(null);

    const headers = token ? { Authorization: `Bearer ${token}` } : {};

    fetch(joinBackendUrl(streamPath), { headers })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buf = await res.arrayBuffer();
        if (cancelled) return;
        const fetchedBlob = new Blob([buf], mimeType ? { type: mimeType } : undefined);
        objectUrl = URL.createObjectURL(fetchedBlob);
        setBlob(fetchedBlob);
        setBlobUrl(objectUrl);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err?.message || 'Failed to load image');
        setLoading(false);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [streamPath, mimeType, token]);

  return { blobUrl, blob, loading, error };
}
