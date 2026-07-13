import { createContext, useContext } from 'react';
import PropTypes from 'prop-types';

/**
 * Carries the "open this image in the preview panel" callback down to image
 * renderers that are nested inside third-party render trees (Streamdown
 * markdown, @json-render/react JSON UI). Those libraries don't forward
 * arbitrary props to leaf components, so a context is the cleanest bridge.
 *
 * The value is either a function `({ src, alt, mimeType, blob }) => void` or
 * `null` when no preview surface is available (images render non-clickable).
 */
const ImagePreviewContext = createContext(null);

export function ImagePreviewProvider({ onImagePreview = null, children }) {
  return (
    <ImagePreviewContext.Provider value={onImagePreview}>{children}</ImagePreviewContext.Provider>
  );
}

ImagePreviewProvider.propTypes = {
  onImagePreview: PropTypes.func,
  children: PropTypes.node,
};

/**
 * Returns the registered image-preview callback, or null when previews are
 * unavailable in the current subtree.
 */
export function useImagePreview() {
  return useContext(ImagePreviewContext);
}

export default ImagePreviewContext;
