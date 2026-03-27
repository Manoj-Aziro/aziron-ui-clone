/**
 * File preview thumbnail for sent messages
 * Uses stored preview data instead of File object
 */

import { FileText } from 'lucide-react';
import { useState } from 'react';

import { fileRegistry } from '@/redux/slices/chat/fileRegistry';

import PdfPreview from '../preview-renderers/PdfPreview';

/**
 * Display file preview thumbnail using stored preview data
 * Used for sent messages where File object is no longer available
 */
export default function SentFilePreview({ fileObj, preview, onClick }) {
  const [imageError, setImageError] = useState(false);

  const fileType = fileObj.type?.toLowerCase() || '';
  const fileName = fileObj.name || 'Unknown file';

  // Determine preview type based on file type and preview data
  const renderPreview = () => {
    // Image files with base64 preview
    if (fileType.startsWith('image/') && preview && preview.startsWith('data:image')) {
      if (imageError) {
        return (
          <div className="flex h-full w-full items-center justify-center bg-muted">
            <FileText className="h-8 w-8 text-muted-foreground/50" />
          </div>
        );
      }
      return (
        <img
          src={preview}
          alt={fileName}
          className="h-full w-full object-cover"
          onError={() => setImageError(true)}
        />
      );
    }

    // PDF files - show first page using PdfPreview component
    if (fileType === 'application/pdf' && preview === 'pdf-preview' && fileObj.fileRefId) {
      // Try to get File from registry for PDF preview
      const file = fileRegistry.get(fileObj.fileRefId);
      if (file) {
        return <PdfPreview file={file} />;
      }
    }

    // Text/CSV files with stored content
    if (
      (fileType === 'text/plain' || fileType === 'text/csv') &&
      preview &&
      typeof preview === 'string' &&
      !preview.startsWith('data:')
    ) {
      const lines = preview.split('\n').slice(0, 15);
      return (
        <div className="flex h-full w-full flex-col overflow-hidden bg-white p-1">
          <div className="flex-1 overflow-hidden">
            <pre className="text-[6px] leading-tight text-gray-700 whitespace-pre-wrap break-words">
              {lines.join('\n')}
            </pre>
          </div>
        </div>
      );
    }

    // Fallback: Show generic file icon
    return (
      <div className="flex h-full w-full items-center justify-center bg-muted">
        <FileText className="h-8 w-8 text-muted-foreground/50" />
      </div>
    );
  };

  return (
    <div
      className="relative flex h-[110px] w-[90px] cursor-pointer flex-col overflow-hidden rounded-lg border border-border bg-background shadow-sm hover:shadow-md transition-shadow"
      onClick={onClick}
    >
      {/* Preview area */}
      <div className="flex-1 overflow-hidden">{renderPreview()}</div>

      {/* File name footer */}
      <div className="border-t border-border bg-muted/50 px-1 py-0.5">
        <p className="truncate text-[8px] text-muted-foreground" title={fileName}>
          {fileName}
        </p>
      </div>
    </div>
  );
}
