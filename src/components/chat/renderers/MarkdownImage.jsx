import PropTypes from 'prop-types';
import { AlertCircle, Loader2 } from 'lucide-react';

import { cn } from '@/lib/utils';
import { useAuthenticatedImage } from '../generated-image/useAuthenticatedImage';

/**
 * Returns true when a markdown image `src` is already a fully-qualified or
 * self-contained URL that the browser can load directly (absolute http(s),
 * protocol-relative, data:, or blob:). Anything else is treated as a
 * backend-relative path that must be resolved against the API base URL and
 * fetched with the auth token.
 */
function isDirectlyLoadableSrc(src) {
  return /^(https?:)?\/\//i.test(src) || /^(data|blob):/i.test(src);
}

/**
 * Custom `img` renderer for markdown content in agent chat. Backend responses
 * embed image links as root-relative paths (e.g. `/api/v1/agents/.../stream`)
 * that lack the API base URL and sit behind an authenticated endpoint. For
 * those, we resolve + fetch the image as an authenticated blob; all other
 * (already absolute / data / blob) sources fall through to a plain <img>.
 */
export function MarkdownImage({ src, alt, ...rest }) {
  const needsAuthFetch = typeof src === 'string' && src && !isDirectlyLoadableSrc(src);

  if (!needsAuthFetch) {
    // Absolute URLs, data:, blob: — render directly. Empty/invalid src renders
    // nothing meaningful but we let the browser handle it for parity.
    return <img src={src} alt={alt || ''} {...rest} />;
  }

  return <AuthenticatedMarkdownImage src={src} alt={alt} {...rest} />;
}

function AuthenticatedMarkdownImage({ src, alt, className, ...rest }) {
  const { blobUrl, loading, error } = useAuthenticatedImage(src);

  if (loading) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted px-2 py-1 text-xs text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Loading image…
      </span>
    );
  }

  if (error || !blobUrl) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted px-2 py-1 text-xs text-muted-foreground">
        <AlertCircle className="h-3.5 w-3.5 text-destructive" />
        {alt || 'Image'} couldn’t be loaded
      </span>
    );
  }

  return (
    <img
      src={blobUrl}
      alt={alt || ''}
      className={cn('max-w-full rounded-lg', className)}
      draggable={false}
      {...rest}
    />
  );
}

MarkdownImage.propTypes = {
  src: PropTypes.string,
  alt: PropTypes.string,
};

AuthenticatedMarkdownImage.propTypes = {
  src: PropTypes.string,
  alt: PropTypes.string,
  className: PropTypes.string,
};

export default MarkdownImage;
