import PropTypes from 'prop-types';
import { AlertCircle, Loader2 } from 'lucide-react';

import { cn } from '@/lib/utils';
import { useAuthenticatedImage } from './useAuthenticatedImage';
import { useImagePreview } from './ImagePreviewContext';

/**
 * True when `src` is a fully-qualified / self-contained URL the browser can
 * load directly (absolute http(s), protocol-relative, data:, blob:). Anything
 * else is treated as a backend-relative path that must be resolved against the
 * API base URL and fetched with the auth token.
 */
function isDirectlyLoadableSrc(src) {
  return /^(https?:)?\/\//i.test(src) || /^(data|blob):/i.test(src);
}

/**
 * Shared image renderer for agent chat content. Used by both the markdown
 * renderer (Streamdown `img`) and the JSON UI renderer (`image` element).
 *
 * Responsibilities:
 *  - Resolve backend-relative paths against the API base URL and fetch them as
 *    authenticated blobs (those endpoints sit behind a Bearer token).
 *  - Render absolute / data / blob sources directly.
 *  - Make the image clickable so it opens in the shared preview panel, matching
 *    the behaviour of uploaded files and generated images.
 */
export function ChatImage({ src, alt, mimeType, className, style, ...rest }) {
  const openImagePreview = useImagePreview();
  const needsAuthFetch = typeof src === 'string' && src && !isDirectlyLoadableSrc(src);

  // Only auth-fetched sources resolve to a blob here; direct sources are shown
  // as-is and their blob (if needed for preview) is fetched lazily on click.
  const { blobUrl, blob, loading, error } = useAuthenticatedImage(
    needsAuthFetch ? src : null,
    mimeType
  );

  if (typeof src !== 'string' || !src) return null;

  const displaySrc = needsAuthFetch ? blobUrl : src;
  const canPreview = typeof openImagePreview === 'function';
  const isClickable = canPreview && Boolean(displaySrc) && !loading && !error;

  if (needsAuthFetch && loading) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted px-2 py-1 text-xs text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Loading image…
      </span>
    );
  }

  if (needsAuthFetch && (error || !displaySrc)) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted px-2 py-1 text-xs text-muted-foreground">
        <AlertCircle className="h-3.5 w-3.5 text-destructive" />
        {alt || 'Image'} couldn’t be loaded
      </span>
    );
  }

  const openPreview = () => {
    if (isClickable) openImagePreview({ src, alt, mimeType, blob });
  };

  return (
    <img
      data-testid="chat-image"
      src={displaySrc}
      alt={alt || ''}
      className={cn('max-w-full rounded-lg', isClickable && 'cursor-pointer', className)}
      style={style}
      draggable={false}
      {...(isClickable && {
        role: 'button',
        tabIndex: 0,
        'aria-label': `Open preview of ${alt || 'image'}`,
        onClick: openPreview,
        onKeyDown: (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openPreview();
          }
        },
      })}
      {...rest}
    />
  );
}

ChatImage.propTypes = {
  src: PropTypes.string,
  alt: PropTypes.string,
  mimeType: PropTypes.string,
  className: PropTypes.string,
  style: PropTypes.object,
};

export default ChatImage;
