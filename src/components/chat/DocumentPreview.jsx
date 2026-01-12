import { Download, Eye } from 'lucide-react';
import PropTypes from 'prop-types';

import { Button } from '@/components/ui/button';

// Constants
const BYTES_PER_KB = 1024;
const MIN_FILE_SIZE_KB = 1;
const DEFAULT_FILE_NAME = 'Document';
const DOCUMENT_ICON = '📄';

/**
 * Extracts file metadata from document data object.
 * @param {Object} documentData - Document data containing metadata
 * @returns {Object} Extracted file metadata
 */
const extractFileMetadata = (documentData) => {
  // Handle nested structure: documentData.data.metadata or documentData.metadata
  const nestedMetadata = documentData?.data?.metadata || {};
  const topLevelMetadata = documentData?.metadata || {};
  const metadata = Object.keys(nestedMetadata).length > 0 ? nestedMetadata : topLevelMetadata;

  const fileName =
    documentData?.name || // Top-level name from backend
    metadata.title ||
    metadata.filename ||
    documentData?.filename ||
    DEFAULT_FILE_NAME;

  // Check multiple locations for file size
  let fileSize = documentData?.size || metadata.size || metadata.fileSize || 0;

  // Check if there's a files_metadata array with file size
  if (!fileSize && metadata.files_metadata && Array.isArray(metadata.files_metadata)) {
    const firstFile = metadata.files_metadata[0];
    fileSize = firstFile?.file_size || 0;
  }

  const fileSizeKB = fileSize > 0 ? Math.round(fileSize / BYTES_PER_KB) : 0;

  return { fileName, fileSizeKB };
};

/**
 * DocumentPreview component displays document information with action buttons.
 * Replaces AdaptiveCard rendering with a custom React component.
 *
 * @component
 * @param {Object} props
 * @param {Object} props.documentData - Document data object containing metadata
 * @param {Function} [props.onDownload] - Callback when download button is clicked
 * @param {Function} [props.onPreview] - Callback when preview button is clicked
 */
function DocumentPreview({ documentData, onDownload, onPreview }) {
  const { fileName, fileSizeKB } = extractFileMetadata(documentData);
  const hasActions = onDownload || onPreview;

  return (
    <div className="rounded-2xl border border-border/60 bg-card p-4 dark:border-zinc-800 max-w-full">
      <div className="flex items-start gap-3">
        <div className="text-4xl flex-shrink-0" role="img" aria-label="Document icon">
          {DOCUMENT_ICON}
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-sm break-words">{fileName}</p>
          {fileSizeKB > 0 && <p className="text-xs text-muted-foreground">{fileSizeKB} KB</p>}
        </div>
      </div>
      {hasActions && (
        <div className="flex flex-wrap gap-2 mt-3">
          {onDownload && (
            <Button
              size="sm"
              variant="default"
              onClick={onDownload}
              className="gap-2 flex-1 min-w-[120px]"
            >
              <Download className="h-4 w-4" />
              Download
            </Button>
          )}
          {onPreview && (
            <Button
              size="sm"
              variant="outline"
              onClick={onPreview}
              className="gap-2 flex-1 min-w-[120px]"
            >
              <Eye className="h-4 w-4" />
              Preview
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

DocumentPreview.propTypes = {
  documentData: PropTypes.shape({
    metadata: PropTypes.object,
    filename: PropTypes.string,
    data: PropTypes.any,
  }).isRequired,
  onDownload: PropTypes.func,
  onPreview: PropTypes.func,
};

export default DocumentPreview;
