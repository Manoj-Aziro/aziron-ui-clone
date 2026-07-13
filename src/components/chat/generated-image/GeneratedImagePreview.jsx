import PropTypes from 'prop-types';
import { AlertCircle, ImageOff, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuthenticatedImage } from './useAuthenticatedImage';
import { parseImageSize } from './parseImageSize';

/**
 * Renders an agent-generated image (from message.metadata.generated_image) at
 * the size reported by the backend, falling back to 1024x1024. The image is
 * fetched from its authenticated `stream_url` as a blob.
 */
export function GeneratedImagePreview({ image, className, onPreview }) {
  const streamPath = image?.stream_url;
  const { blobUrl, blob, loading, error } = useAuthenticatedImage(streamPath, image?.mime_type);
  const { displayWidth, displayHeight, aspectRatio } = parseImageSize(image?.size);

  if (!streamPath) return null;

  const frameStyle = {
    width: displayWidth,
    maxWidth: '100%',
    aspectRatio,
  };

  const isClickable = typeof onPreview === 'function' && Boolean(blobUrl) && !loading && !error;
  const openPreview = () => {
    if (isClickable) onPreview({ image, blob });
  };

  return (
    <div
      className={cn(
        'relative mt-2 overflow-hidden rounded-lg border border-border bg-muted',
        isClickable &&
          'cursor-pointer transition-colors hover:border-primary/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        className
      )}
      style={frameStyle}
      {...(isClickable && {
        role: 'button',
        tabIndex: 0,
        'aria-label': `Open preview of ${image?.file_name || 'generated image'}`,
        onClick: openPreview,
        onKeyDown: (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openPreview();
          }
        },
      })}
    >
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      )}

      {error && !loading && (
        <div
          data-testid="generated-image-error"
          className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-2 text-center"
        >
          <AlertCircle className="h-5 w-5 text-destructive" />
          <p className="text-[11px] text-muted-foreground">Couldn’t load image</p>
        </div>
      )}

      {!error && blobUrl && (
        <img
          data-testid="generated-image"
          src={blobUrl}
          alt={image?.file_name || 'Generated image'}
          width={displayWidth || undefined}
          height={displayHeight || undefined}
          className="h-full w-full object-cover"
          draggable={false}
        />
      )}

      {!loading && !error && !blobUrl && (
        <div className="absolute inset-0 flex items-center justify-center">
          <ImageOff className="h-5 w-5 text-muted-foreground" />
        </div>
      )}
    </div>
  );
}

GeneratedImagePreview.propTypes = {
  image: PropTypes.shape({
    file_id: PropTypes.string,
    file_name: PropTypes.string,
    mime_type: PropTypes.string,
    stream_url: PropTypes.string,
    size: PropTypes.string,
  }),
  className: PropTypes.string,
  onPreview: PropTypes.func,
};

export default GeneratedImagePreview;
