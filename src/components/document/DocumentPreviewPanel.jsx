import { X } from 'lucide-react';
import PropTypes from 'prop-types';

import DocumentViewer from '@/components/document/DocumentViewer';
import { Button } from '@/components/ui/button';

/**
 * Presentational panel that renders a document preview (header + DocumentViewer).
 * It owns no state — the hosting view decides when to mount it (based on the
 * documentPreview slice) and how to close it. Kept standalone so any "view"
 * (Agents, Marketplace, …) can drop it into its own layout panel.
 */
export function DocumentPreviewPanel({ previewData, onClose }) {
  if (!previewData) {
    return null;
  }

  return (
    <div className="flex flex-1 flex-col h-full bg-background">
      <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
        <h2 className="text-lg font-semibold">
          {previewData?.showOriginal ? 'Original Document' : 'Converted Document'}
        </h2>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close preview">
          <X className="h-5 w-5" />
        </Button>
      </div>
      <div className="flex-1 overflow-hidden">
        <DocumentViewer
          file={previewData?.originalFile}
          convertedData={previewData?.convertedData}
          showOriginal={previewData?.showOriginal}
          documentType={previewData?.documentType}
          documentTemplate={previewData?.documentTemplate}
        />
      </div>
    </div>
  );
}

DocumentPreviewPanel.propTypes = {
  previewData: PropTypes.object,
  onClose: PropTypes.func.isRequired,
};

export default DocumentPreviewPanel;
