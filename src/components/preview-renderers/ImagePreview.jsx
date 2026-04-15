import { useState, useEffect, memo } from 'react';
import PropTypes from 'prop-types';
import { Loader2 } from 'lucide-react';

/**
 * ImagePreview Component
 * Displays an image file preview
 */
function ImagePreviewInternal({ file, fileObj, alt = 'Preview' }) {
  // Stable boolean — only true once base64 data has been set; never reverts to false.
  // Using a primitive prevents the effect from re-running on every fileObj reference
  // change caused by Redux state spreads (e.g. status: 'processing' → 'completed').
  const hasBase64Data = Boolean(fileObj?.data);

  // If we have base64 data immediately available, start with it and no loading
  const [preview, setPreview] = useState(fileObj?.data || null);
  const [loading, setLoading] = useState(() => {
    // Only show loading if we have a file to process (not base64 data)
    return !fileObj?.data && Boolean(file);
  });

  useEffect(() => {
    // If we already have base64 data, nothing to do
    if (hasBase64Data) {
      return;
    }

    if (!file) {
      return;
    }

    let isActive = true; // Flag to ignore updates after unmount/file change

    // Otherwise read from file
    const reader = new FileReader();

    reader.onload = (e) => {
      if (!isActive) return; // Ignore if component unmounted or file changed

      setPreview(e.target.result);
      setLoading(false);
    };

    reader.onerror = () => {
      if (!isActive) return; // Ignore if component unmounted or file changed

      setLoading(false);
    };

    reader.readAsDataURL(file);

    // Cleanup: mark as inactive to ignore pending read operations
    return () => {
      isActive = false;
    };
  }, [file, hasBase64Data]);

  if (loading) {
    return (
      <div className="flex items-center justify-center w-full h-full bg-muted">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!preview) {
    return (
      <div className="flex items-center justify-center w-full h-full bg-muted p-2">
        <p className="text-xs text-destructive text-center">Failed to load image</p>
      </div>
    );
  }

  return <img src={preview} alt={alt} className="w-full h-full object-cover" />;
}

ImagePreviewInternal.propTypes = {
  file: PropTypes.instanceOf(File),
  fileObj: PropTypes.shape({
    data: PropTypes.string,
    name: PropTypes.string,
    type: PropTypes.string,
  }),
  alt: PropTypes.string,
};

// Wrapper component with memo and key-based remounting
export const ImagePreview = memo(function ImagePreview({ file, fileObj, alt }) {
  // Use file name as key to force remount when file changes, preventing content flashing
  const key = file?.name || fileObj?.name || 'default';

  return <ImagePreviewInternal key={key} file={file} fileObj={fileObj} alt={alt} />;
});

export default ImagePreview;
