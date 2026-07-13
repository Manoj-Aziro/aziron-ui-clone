import { fileRegistry } from '@/redux/slices/chat/fileRegistry';
import { joinBackendUrl } from '@/lib/backendUrl';
import fileUploadService from '@/services/fileUploadService';

/**
 * Utility functions for Agent Chat Sidebar
 */

/**
 * Constants
 */
const MAX_TOTAL_FILE_SIZE = 5 * 1024 * 1024; // 5MB in bytes
export const MAX_FILE_SIZE_MB = 5;
export const MAX_FILES_PER_UPLOAD = 10;

/**
 * Calculate total size of selected files
 * @param {Array} selectedFiles - Array of file objects
 * @returns {number} Total size in bytes
 */
export function calculateTotalFileSize(selectedFiles) {
  return selectedFiles.reduce((sum, fileObj) => {
    // Support both old format (fileObj.file.size) and new format (fileObj.size)
    const fileSize = fileObj.file?.size ?? fileObj.size ?? 0;
    return sum + fileSize;
  }, 0);
}

/**
 * Validate if adding new files would exceed size limit
 * @param {Array} selectedFiles - Currently selected files
 * @param {Array|File} newFiles - New files to add (array or single file)
 * @returns {Object} { isValid: boolean, totalSize: number, totalMB: string }
 */
export function validateFileSize(selectedFiles, newFiles) {
  const currentTotalSize = calculateTotalFileSize(selectedFiles);
  const filesArray = Array.isArray(newFiles) ? newFiles : [newFiles];
  const newFilesSize = filesArray.reduce((sum, file) => sum + file.size, 0);
  const totalSize = currentTotalSize + newFilesSize;
  const isValid = totalSize <= MAX_TOTAL_FILE_SIZE;
  const totalMB = (totalSize / (1024 * 1024)).toFixed(2);

  return { isValid, totalSize, totalMB };
}

/**
 * Validate the number of files in an upload batch
 * @param {Array} files - Files to validate (File[] or wrapped file objects[])
 * @returns {Object} { isValid: boolean, count: number }
 */
export function validateFileCount(files) {
  if (files == null) return { isValid: true, count: 0 };
  const count = Array.isArray(files) ? files.length : 1;
  return {
    isValid: count <= MAX_FILES_PER_UPLOAD,
    count,
  };
}

/**
 * Create file object with metadata for upload
 * @param {File} file - File object
 * @returns {Object} File object with metadata
 */
export function createFileObject(file) {
  const preview = file.type?.startsWith('image/') ? URL.createObjectURL(file) : null;
  return {
    file,
    preview,
    id: `${Date.now()}-${Math.random()}`,
    uploadProgress: 0,
    uploadStatus: 'idle', // 'idle' | 'uploading' | 'completed' | 'error'
  };
}

/**
 * Create file attachment info for message
 * @param {Object} fileObj - File object with metadata
 * @returns {Object} Attachment info
 */
export function createFileAttachmentInfo(fileObj) {
  return {
    name: fileObj.file.name,
    size: fileObj.file.size,
    type: fileObj.file.type,
    fileRef: fileObj.file, // Store File reference for lazy loading on preview
    preview: fileObj.preview, // Keep preview URL for images
    uploadProgress: 0,
    uploadStatus: 'uploading',
  };
}

function getUploadStatusFromProgress(fileProgress) {
  if (fileProgress === 100) return 'completed';
  if (fileProgress > 0) return 'uploading';
  return 'idle';
}

/**
 * Create progress callback for file uploads
 * @param {Array} fileSizes - Array of file sizes
 * @param {Array} fileAttachmentsInfo - File attachments metadata
 * @param {Function} onUpdate - Callback to update progress
 * @returns {Function} Progress callback function
 */
export function createProgressCallback(fileSizes, fileAttachmentsInfo, onUpdate) {
  // Calculate cumulative byte ranges for each file
  const fileRanges = [];
  let cumulativeBytes = 0;
  fileSizes.forEach((size) => {
    fileRanges.push({
      start: cumulativeBytes,
      end: cumulativeBytes + size,
      size,
    });
    cumulativeBytes += size;
  });

  return (progressEvent) => {
    if (progressEvent.total) {
      const totalUploaded = progressEvent.loaded;

      // Calculate progress for each file based on uploaded bytes
      const updatedAttachments = fileAttachmentsInfo.map((f, idx) => {
        const range = fileRanges[idx];
        let fileProgress;

        if (totalUploaded >= range.end) {
          // File completely uploaded
          fileProgress = 100;
        } else if (totalUploaded > range.start) {
          // File partially uploaded
          const bytesUploaded = totalUploaded - range.start;
          fileProgress = Math.round((bytesUploaded / range.size) * 100);
        } else {
          // File not yet started
          fileProgress = 0;
        }

        return {
          ...f,
          uploadProgress: fileProgress,
          uploadStatus: getUploadStatusFromProgress(fileProgress),
        };
      });

      onUpdate(updatedAttachments);
    }
  };
}

/**
 * Revoke blob URLs from file objects
 * @param {Array} fileObjects - Array of file objects with preview URLs
 */
export function revokeBlobUrls(fileObjects) {
  fileObjects.forEach((fileObj) => {
    if (fileObj.preview) {
      URL.revokeObjectURL(fileObj.preview);
    }
  });
}

/**
 * Revoke blob URLs from message attachments
 * @param {Array} messages - Array of messages
 */
export function revokeMessageBlobUrls(messages) {
  messages.forEach((msg) => {
    if (Array.isArray(msg.fileAttachments)) {
      msg.fileAttachments.forEach((attachment) => {
        if (attachment?.preview && attachment.preview.startsWith('blob:')) {
          URL.revokeObjectURL(attachment.preview);
        }
      });
    }
  });
}

function getSafeTimestamp(dateLike) {
  if (!dateLike) return 0;
  const time = new Date(dateLike).getTime();
  return Number.isFinite(time) ? time : 0;
}

export function sortTopFiveConversations(conversations) {
  if (!Array.isArray(conversations)) {
    return [];
  }

  return [...conversations]
    .sort((a, b) => {
      const aTime = getSafeTimestamp(a?.last_message_at);
      const bTime = getSafeTimestamp(b?.last_message_at);
      return bTime - aTime;
    })
    .slice(0, 5);

  // .map((conversation) => ({
  //   id: conversation.id,
  //   text: conversation.title || 'New Chat',
  // }));
}

/**
 * Lazy load file data as base64
 * @param {File} fileRef - File reference
 * @param {Object} fileInfo - File metadata for error logging
 * @returns {Promise<string>} Base64 encoded file data
 */
export async function lazyLoadFileData(fileRef, fileInfo = {}) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = (event) => {
      const error = event?.target?.error;
      console.error('Failed to read file with FileReader', {
        fileName: fileInfo.name,
        fileType: fileInfo.type,
        error,
      });
      reject(error instanceof Error ? error : new Error('Failed to read file with FileReader'));
    };
    reader.readAsDataURL(fileRef);
  });
}

const getFilePreviewReference = (fileAttachment) => {
  if (fileAttachment.fileRefId) {
    return fileRegistry.get(fileAttachment.fileRefId);
  }

  if (fileAttachment.fileRef) {
    return fileAttachment.fileRef;
  }

  return null;
};

const createFilePreviewLoadError = (fileName) => ({
  success: false,
  error: {
    title: `Failed to load preview for "${fileName}". The file may be corrupted or inaccessible.`,
    description: 'Try re-uploading the file or contact support if the issue persists.',
  },
});

const createMissingFilePreviewError = (fileName) => ({
  success: false,
  error: {
    title: `Unable to preview "${fileName}". File data not available.`,
    description: 'File previews require file data or a file reference.',
  },
});

const fetchServerPreviewData = async (fileMetadataId, isDev) => {
  try {
    const res = await fileUploadService.getFileContent(fileMetadataId);
    if (res?.base64_content && res?.content_type) {
      return {
        fileData: `data:${res.content_type};base64,${res.base64_content}`,
        serverContentType: res.content_type,
      };
    }
  } catch (error) {
    if (isDev) {
      console.error('Server file fetch failed for preview:', error);
    }
  }

  return { fileData: null, serverContentType: null };
};

const loadFilePreviewFromReference = async ({ fileAttachment, isDev }) => {
  const fileRef = getFilePreviewReference(fileAttachment);
  if (!fileRef) {
    return null;
  }

  try {
    return await lazyLoadFileData(fileRef, {
      name: fileAttachment.name,
      type: fileAttachment.type,
    });
  } catch (error) {
    if (isDev) {
      console.error('File preview lazy load failed:', error);
    }
    throw error;
  }
};

const resolveFilePreviewData = async ({ fileAttachment, isDev }) => {
  if (fileAttachment.data) {
    return {
      fileData: fileAttachment.data,
      serverContentType: null,
    };
  }

  const referencedFileData = await loadFilePreviewFromReference({ fileAttachment, isDev });
  if (referencedFileData) {
    return {
      fileData: referencedFileData,
      serverContentType: null,
    };
  }

  if (fileAttachment.fileMetadataId) {
    return fetchServerPreviewData(fileAttachment.fileMetadataId, isDev);
  }

  return { fileData: null, serverContentType: null };
};

/**
 * Handle file preview - supports multiple data sources
 * Supports both pre-loaded base64 data and lazy loading from File objects
 * @param {Object} fileAttachment - File attachment object
 * @param {boolean} isDev - Development mode flag for logging
 * @returns {Promise<Object>} Preview data or error
 */
export async function handleFilePreview(fileAttachment, isDev = false) {
  let previewData;
  try {
    previewData = await resolveFilePreviewData({ fileAttachment, isDev });
  } catch {
    return createFilePreviewLoadError(fileAttachment.name);
  }

  // Check if we have any data source available
  if (!previewData.fileData) {
    return createMissingFilePreviewError(fileAttachment.name);
  }

  return {
    success: true,
    data: {
      originalFile: {
        name: fileAttachment.name,
        type: previewData.serverContentType || fileAttachment.type,
        data: previewData.fileData,
        size: fileAttachment.size,
      },
      convertedData: null,
      showOriginal: true,
    },
  };
}

/**
 * Build preview data for an agent-generated image so it opens in the same
 * DocumentViewer used by uploaded files. Reuses the already-loaded blob when
 * available, otherwise fetches the authenticated stream_url. Returns the same
 * { success, data } shape as handleFilePreview.
 *
 * @param {Object} params
 * @param {Object} params.image - metadata.generated_image { file_name, mime_type, stream_url, ... }
 * @param {Blob}   [params.blob] - already-downloaded image bytes (preferred)
 * @param {string} [params.token] - auth token for the fallback fetch
 * @param {boolean} [params.isDev] - dev-mode logging flag
 */
export async function buildGeneratedImagePreview({ image, blob, token, isDev = false } = {}) {
  const failure = {
    success: false,
    error: {
      title: `Unable to preview "${image?.file_name || 'generated image'}".`,
      description: 'The image could not be loaded. Please try again.',
    },
  };

  try {
    let imageBlob = blob;

    if (!imageBlob) {
      if (!image?.stream_url) return failure;
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch(joinBackendUrl(image.stream_url), { headers });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      imageBlob = await res.blob();
    }

    const dataUrl = await lazyLoadFileData(imageBlob, {
      name: image?.file_name,
      type: image?.mime_type,
    });

    return {
      success: true,
      data: {
        originalFile: {
          name: image?.file_name || 'generated-image',
          type: image?.mime_type || imageBlob.type || 'image/png',
          data: dataUrl,
          size: imageBlob.size,
        },
        convertedData: null,
        showOriginal: true,
      },
    };
  } catch (error) {
    if (isDev) {
      console.error('Generated image preview failed:', error);
    }
    return failure;
  }
}

const isDirectImageUrl = (src) => /^(https?:)?\/\//i.test(src) || /^(data|blob):/i.test(src);

const deriveImageName = (src) => {
  if (typeof src !== 'string') return '';
  try {
    const path = src.split(/[?#]/)[0];
    const last = path.split('/').findLast(Boolean) || '';
    return /\.[a-z0-9]+$/i.test(last) ? last : '';
  } catch {
    return '';
  }
};

/**
 * Build preview data for an arbitrary chat image (markdown `![](url)` or a JSON
 * UI `image` element) so it opens in the same DocumentViewer used by uploaded
 * files. Reuses an already-downloaded blob when available; otherwise fetches the
 * source, resolving backend-relative paths against the API base URL and sending
 * the auth token only for those internal paths. Returns the same
 * { success, data } shape as handleFilePreview.
 *
 * @param {Object} params
 * @param {string} [params.src] - image URL (relative backend path or absolute)
 * @param {string} [params.alt] - alt text, used for the preview file name
 * @param {string} [params.mimeType] - mime type hint for the blob
 * @param {Blob}   [params.blob] - already-downloaded image bytes (preferred)
 * @param {string} [params.token] - auth token for backend-relative fetches
 * @param {boolean} [params.isDev] - dev-mode logging flag
 */
export async function buildImagePreview({ src, alt, mimeType, blob, token, isDev = false } = {}) {
  const failure = {
    success: false,
    error: {
      title: `Unable to preview "${alt || 'image'}".`,
      description: 'The image could not be loaded. Please try again.',
    },
  };

  try {
    let imageBlob = blob;

    if (!imageBlob) {
      if (!src) return failure;
      const isDirect = isDirectImageUrl(src);
      const fetchUrl = isDirect ? src : joinBackendUrl(src);
      // Only attach the auth header to internal (backend-relative) paths so we
      // never leak the token to an external/data/blob source.
      const headers = !isDirect && token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch(fetchUrl, { headers });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      imageBlob = await res.blob();
    }

    const dataUrl = await lazyLoadFileData(imageBlob, { name: alt, type: mimeType });
    const fileName = alt || deriveImageName(src) || 'image';

    return {
      success: true,
      data: {
        originalFile: {
          name: fileName,
          type: mimeType || imageBlob.type || 'image/png',
          data: dataUrl,
          size: imageBlob.size,
        },
        convertedData: null,
        showOriginal: true,
      },
    };
  } catch (error) {
    if (isDev) {
      console.error('Image preview failed:', error);
    }
    return failure;
  }
}

/**
 * Handle file drop validation and processing
 * @param {Array} droppedFiles - Files from drop event
 * @param {Array} selectedFiles - Currently selected files
 * @param {Function} validateFileFn - File validation function
 * @param {Object} validationOptions - Validation options
 * @returns {Object} Result with validFiles and errors
 */
export function handleFileDrop(droppedFiles, selectedFiles, validateFileFn, validationOptions) {
  const validFiles = [];
  const errors = [];

  const { isValid, totalMB } = validateFileSize(selectedFiles, droppedFiles);

  if (!isValid) {
    return {
      success: false,
      sizeError: `Total file size (${totalMB} MB) exceeds the 5 MB limit. Please remove some files or select smaller files.`,
      validFiles: [],
      errors: [],
    };
  }

  droppedFiles.forEach((file) => {
    const error = validateFileFn(file, validationOptions);
    if (error) {
      errors.push(`${file.name}: ${error}`);
    } else {
      validFiles.push(createFileObject(file));
    }
  });

  return {
    success: validFiles.length > 0 || errors.length === 0,
    validFiles,
    errors,
    sizeError: null,
  };
}

/**
 * Generate style classes for chat sidebar layout
 * @param {boolean} isExpanded - Whether sidebar is expanded
 * @param {boolean} shouldShowPreviewPanel - Whether preview panel should show
 * @param {Function} cn - Classname utility function
 * @returns {Object} Object containing all style classes
 */
export function getChatSidebarClasses(isExpanded, shouldShowPreviewPanel, cn) {
  return {
    contentContainer: cn(
      'flex flex-1 flex-col gap-4 w-full px-4',
      isExpanded ? undefined : 'mx-auto max-w-3xl',
      shouldShowPreviewPanel ? 'lg:mx-0 lg:flex-none lg:w-auto' : undefined
    ),
    contentWrapper: cn(
      'flex flex-1 min-h-0 overflow-hidden',
      shouldShowPreviewPanel ? 'flex-row gap-0' : 'flex-col'
    ),
    chatSection: cn(
      'flex flex-col overflow-hidden',
      shouldShowPreviewPanel ? 'flex-1 min-w-0' : 'flex-1'
    ),
    sidebarContent: cn(
      'flex-1 min-h-0 overflow-y-auto px-4 py-4 bg-background',
      isExpanded ? 'lg:px-8' : undefined
    ),
    quickPromptsOuter: cn('px-4 pt-2 lg:border-sidebar-border', isExpanded ? 'lg:px-8' : undefined),
    quickPromptsInner: cn(
      'space-y-2 w-full',
      isExpanded ? 'px-2' : 'mx-auto max-w-3xl',
      shouldShowPreviewPanel ? 'lg:mx-0' : undefined
    ),
    footer: cn(
      'border-t border-b border-l border-r p-0 border-border/60 rounded-lg lg:border-sidebar-border m-2'
    ),
    footerInner: cn(
      'relative flex items-stretch mx-auto w-full max-w-5xl h-full',
      shouldShowPreviewPanel ? 'lg:mx-0' : undefined
    ),
    previewSection: cn(
      'flex min-h-0 flex-col overflow-y-auto border-l border-border/60',
      'flex-[3]'
    ),
    previewPanel: cn('flex flex-1 flex-col h-full bg-background'),
  };
}

export const debounce = (func, wait) => {
  let timeout;

  const debounced = (...args) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  };

  debounced.cancel = () => {
    clearTimeout(timeout);
  };

  return debounced;
};

/**
 * Check if any provided condition is truthy
 * @param {...unknown} conditions - Conditions to evaluate for truthiness
 * @returns {boolean} True if any provided condition is truthy, false otherwise
 */
export function anyTrue(...conditions) {
  return conditions.some(Boolean);
}
