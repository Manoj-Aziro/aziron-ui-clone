import { useState, useRef } from 'react';
import PropTypes from 'prop-types';
import { pdf } from '@react-pdf/renderer';
import { Packer } from 'docx';

import PaginatedDocument from './PaginatedDocument';
import { PDF_STYLE_CONFIG } from '@/templates/styles-config/document-style';
import { PAGE_HEIGHT, PAGE_WIDTH } from '@/constants';
import DocumentControls from './DocumentControls';
import { convertDataToDocxWithHeader } from '@/utils/document-helper';
import { getTemplateComponent } from '@/utils/template-util';

export default function ConvertedDocumentViewer({
  documentData,
  dataAttribute = null,
  originalFile = null,
  documentType = 'cv',
  templateId = 'standard',
}) {
  // Local zoom state
  const [zoom, setZoom] = useState(100);
  const containerRef = useRef(null);

  // Zoom controls
  const handleZoomIn = () => setZoom((prev) => Math.min(200, prev + 10));
  const handleZoomOut = () => setZoom((prev) => Math.max(50, prev - 10));

  // Download converted document as DOCX with editable text
  const handleDownloadAsDocx = async () => {
    try {
      if (!documentData) {
        console.error('No document data available for DOCX download');
        return;
      }

      // Convert document data to DOCX with header (same logic as template preview)
      const doc = await convertDataToDocxWithHeader(documentData);

      // Generate and download
      const blob = await Packer.toBlob(doc);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;

      // Generate filename: if original file exists, use its name with .docx extension
      // Otherwise use 'converted-document.docx'
      let filename = 'converted-document.docx';
      if (originalFile?.name) {
        const baseName = originalFile.name.replace(/\.[^/.]+$/, '');
        filename = `${baseName}-converted.docx`;
      }

      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Failed to download as DOCX:', error);
    }
  };

  // Download converted document as PDF using @react-pdf/renderer
  const handleDownloadAsPdf = async () => {
    try {
      if (!documentData) {
        console.error('No document data available for PDF download');
        return;
      }

      // Get download template from registry
      const DownloadTemplate = getTemplateComponent(documentType, templateId, 'download');
      if (!DownloadTemplate) {
        console.error(`Download template not found: ${documentType}.${templateId}.download`);
        return;
      }

      // Generate filename: if original file exists, use its name with .pdf extension
      // Otherwise use 'converted-document.pdf'
      let filename = 'converted-document.pdf';
      if (originalFile?.name) {
        const baseName = originalFile.name.replace(/\.[^/.]+$/, '');
        filename = `${baseName}-converted.pdf`;
      }

      // Generate PDF blob using @react-pdf/renderer
      const blob = await pdf(<DownloadTemplate documentData={documentData} />).toBlob();

      // Create download link
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Failed to download as PDF:', error);
    }
  };

  if (!documentData) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground">
        <p className="text-sm">No converted data available</p>
      </div>
    );
  }

  // Get preview template from registry
  const PreviewTemplate = getTemplateComponent(documentType, templateId, 'preview');
  if (!PreviewTemplate) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground">
        <p className="text-sm">
          Preview template not found: {documentType}.{templateId}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Controls Bar with Download Selector */}
      <DocumentControls
        zoom={zoom}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        showFormatSelector={true}
        onDownloadPdf={handleDownloadAsPdf}
        onDownloadDocx={handleDownloadAsDocx}
      />

      {/* Document Content - Vertical Scroll */}
      <div
        ref={containerRef}
        className="flex-1 overflow-auto bg-gray-100 flex items-start justify-center px-2 sm:px-4 py-4"
        {...(dataAttribute && { [dataAttribute]: true })}
      >
        <div
          className="w-full max-w-[595px]"
          style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top center' }}
        >
          <PaginatedDocument
            Template={PreviewTemplate}
            documentData={documentData}
            styleConfig={PDF_STYLE_CONFIG}
            pageHeight={PAGE_HEIGHT}
            pageWidth={PAGE_WIDTH}
          />
        </div>
      </div>
    </div>
  );
}

ConvertedDocumentViewer.propTypes = {
  documentData: PropTypes.object,
  dataAttribute: PropTypes.string,
  documentType: PropTypes.string,
  templateId: PropTypes.string,
  originalFile: PropTypes.shape({
    name: PropTypes.string,
    type: PropTypes.string,
    data: PropTypes.string,
    size: PropTypes.number,
  }),
};
