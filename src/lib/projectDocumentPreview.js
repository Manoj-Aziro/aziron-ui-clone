/**
 * @param {string} fileName
 * @param {string} [mimeType]
 * @returns {'image' | 'pdf' | 'docx' | 'doc-legacy' | 'unsupported'}
 */
export function getDocumentPreviewKind(fileName, mimeType = '') {
  const lower = (fileName ?? '').toLowerCase();
  const mime = (mimeType ?? '').toLowerCase();

  if (mime.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(lower)) {
    return 'image';
  }
  if (mime === 'application/pdf' || mime.includes('pdf') || lower.endsWith('.pdf')) {
    return 'pdf';
  }
  if (lower.endsWith('.doc') && !lower.endsWith('.docx')) {
    return 'doc-legacy';
  }
  // Only match Word documents, not other Office formats (like XLSX)
  if (
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    mime.includes('wordprocessingml') ||
    lower.endsWith('.docx')
  ) {
    return 'docx';
  }
  return 'unsupported';
}

/** Whether we can create an immediate object URL for in-browser preview. */
export function supportsObjectUrlPreview(fileName, mimeType = '') {
  const kind = getDocumentPreviewKind(fileName, mimeType);
  return kind === 'image' || kind === 'pdf';
}

/** Normalize blob MIME for viewers when the browser reports octet-stream. */
export function normalizePreviewBlob(blob, fileName) {
  const kind = getDocumentPreviewKind(fileName, blob.type ?? '');
  if (blob.type && blob.type !== 'application/octet-stream') return blob;

  if (kind === 'pdf') {
    return new Blob([blob], { type: 'application/pdf' });
  }
  if (kind === 'docx') {
    return new Blob([blob], {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
  }
  if (kind === 'image') {
    const ext = (fileName ?? '').toLowerCase().split('.').pop();
    const mimeMap = {
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      png: 'image/png',
      gif: 'image/gif',
      webp: 'image/webp',
      bmp: 'image/bmp',
      svg: 'image/svg+xml',
    };
    const detectedMime = mimeMap[ext] || 'image/png';
    return new Blob([blob], { type: detectedMime });
  }
  return blob;
}
