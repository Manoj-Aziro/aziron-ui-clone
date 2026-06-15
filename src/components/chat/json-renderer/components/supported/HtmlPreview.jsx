import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { joinBackendUrl } from '@/lib/backendUrl';

// URLs we must not rewrite: already-absolute, inline data, mail-client-only (cid),
// or non-http schemes / pure fragments.
const ABSOLUTE_OR_SPECIAL_URL = /^(https?:|data:|blob:|cid:|mailto:|tel:|#)/i;

// Elements whose `src` loads a sub-resource from the backend and therefore needs
// an authenticated blob fetch (the bare URL would 401 inside the iframe).
const RESOURCE_SELECTOR = 'img[src], source[src], video[src], audio[src]';

// A backend-relative URL is anything that isn't absolute/special and isn't a
// protocol-relative URL (`//host/...`). These are the paths missing a base URL.
const isBackendRelative = (url) =>
  typeof url === 'string' &&
  url.trim() !== '' &&
  !ABSOLUTE_OR_SPECIAL_URL.test(url) &&
  !url.startsWith('//');

/**
 * Renders an HTML document in a sandboxed iframe for safe preview.
 *
 * Relative resource/link URLs in the markup (e.g. an agent file
 * `/api/v1/agents/<id>/files/<id>/stream`) are missing the API base URL, so we
 * resolve them with `joinBackendUrl`. Resources behind authenticated endpoints
 * are fetched as blobs with the auth token (mirroring `useAuthenticatedImage`)
 * and swapped for object URLs, since an iframe `<img>` cannot send the header.
 */
export function HtmlPreview({ html, className, title = 'HTML preview' }) {
  const token = useSelector((state) => state.auth?.token);
  const [srcDoc, setSrcDoc] = useState('');

  useEffect(() => {
    if (!html || typeof window === 'undefined' || typeof window.DOMParser === 'undefined') {
      setSrcDoc(html || '');
      return undefined;
    }

    let cancelled = false;
    const objectUrls = [];

    const build = async () => {
      const doc = new window.DOMParser().parseFromString(html, 'text/html');

      // Links: just resolve to absolute URLs (no fetch needed).
      doc.querySelectorAll('a[href], link[href]').forEach((el) => {
        const href = el.getAttribute('href');
        if (isBackendRelative(href)) {
          el.setAttribute('href', joinBackendUrl(href));
        }
      });

      // Resources: resolve to absolute, and fetch authenticated paths as blobs.
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      await Promise.all(
        Array.from(doc.querySelectorAll(RESOURCE_SELECTOR)).map(async (el) => {
          const src = el.getAttribute('src');
          if (!isBackendRelative(src)) return;

          const absolute = joinBackendUrl(src);
          try {
            const res = await fetch(absolute, { headers });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const blob = await res.blob();
            const objectUrl = URL.createObjectURL(blob);
            objectUrls.push(objectUrl);
            el.setAttribute('src', objectUrl);
          } catch {
            // Fall back to the absolute URL; a broken image is acceptable here.
            el.setAttribute('src', absolute);
          }
        })
      );

      if (cancelled) {
        objectUrls.forEach((url) => URL.revokeObjectURL(url));
        return;
      }
      setSrcDoc(`<!doctype html>${doc.documentElement.outerHTML}`);
    };

    build();

    return () => {
      cancelled = true;
      objectUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [html, token]);

  return (
    <iframe
      title={title}
      srcDoc={srcDoc}
      sandbox=""
      referrerPolicy="no-referrer"
      className={className}
    />
  );
}

export default HtmlPreview;
