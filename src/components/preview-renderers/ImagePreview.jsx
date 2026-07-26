import { useState, useEffect, memo } from 'react';
import PropTypes from 'prop-types';
import { Loader2 } from 'lucide-react';

/**
 * ImagePreview Component
 * Displays an image file preview
 */
function ImagePreviewInternal({ file, fileObj, alt = 'Preview' }) {
  // Check both data fields: sent messages store base64 in `data`, upload previews store it in `preview`
  const externalData = fileObj?.data ?? fileObj?.preview ?? null;

  const [localPreview, setLocalPreview] = useState(null);
  const [readFailed, setReadFailed] = useState(false);

  useEffect(() => {
    // External data already available — no FileReader needed
    if (externalData) return;
    if (!file) return;

    let isActive = true;

    const reader = new FileReader();

    reader.onload = (e) => {
      if (!isActive) return;
      setLocalPreview(e.target.result);
    };

    reader.onerror = () => {
      if (!isActive) return;
      setReadFailed(true);
    };

    reader.readAsDataURL(file);

    return () => {
      isActive = false;
    };
  }, [file, externalData]);

  const preview = externalData || localPreview;

  if (!preview) {
    if (readFailed) {
      return (
        <div className="flex items-center justify-center w-full h-full bg-muted p-2">
          <p className="text-xs text-destructive text-center">Failed to load image</p>
        </div>
      );
    }
    // No data yet — FileReader is loading, or an async source (e.g. context-file fetch) is
    // still in-flight. Show a spinner rather than a premature error.
    return (
      <div className="flex items-center justify-center w-full h-full bg-muted">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return <img src={preview} alt={alt} className="w-full h-full object-cover" />;
}

ImagePreviewInternal.propTypes = {
  file: PropTypes.instanceOf(File),
  fileObj: PropTypes.shape({
    data: PropTypes.string,
    preview: PropTypes.string,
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

ImagePreview.propTypes = {
  alt: PropTypes.string,
  file: PropTypes.instanceOf(File),
  fileObj: PropTypes.shape({
    data: PropTypes.string,
    name: PropTypes.string,
    preview: PropTypes.string,
    type: PropTypes.string,
  }),
};

export default ImagePreview;
