import PropTypes from 'prop-types';
import OriginalDocumentViewer from './OriginalDocumentViewer';
import ConvertedDocumentViewer from './ConvertedDocumentViewer';

/**
 * DocumentViewer - Unified component that displays either original or converted document
 * @param {Object} props
 * @param {Object} props.file - Original file object {name, type, data, size}
 * @param {Object} props.convertedData - Converted document data (JSON)
 * @param {boolean} props.showOriginal - If true, show original; if false, show converted
 */
export default function DocumentViewer({
  file = null,
  convertedData = null,
  showOriginal = false,
  documentType = 'resume',
  documentTemplate = 'professional',
}) {
  // Show original document
  if (showOriginal && file) {
    return <OriginalDocumentViewer file={file} />;
  }

  // Show converted document
  if (!showOriginal && convertedData) {
    return (
      <ConvertedDocumentViewer
        documentData={convertedData}
        originalFile={file}
        dataAttribute="data-converted-document"
        type={documentType}
        template={documentTemplate}
      />
    );
  }

  // No data to display
  return (
    <div
      className="flex items-center justify-center h-full text-muted-foreground"
      role="alert"
      aria-live="polite"
    >
      <p className="text-sm">No document available</p>
    </div>
  );
}

DocumentViewer.propTypes = {
  file: PropTypes.shape({
    name: PropTypes.string,
    type: PropTypes.string,
    data: PropTypes.string,
    size: PropTypes.number,
  }),
  convertedData: PropTypes.object,
  showOriginal: PropTypes.bool,
  documentType: PropTypes.string,
  documentTemplate: PropTypes.string,
};
