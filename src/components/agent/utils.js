/**
 * Utility functions for Agent Chat Sidebar
 */

/**
 * Constants
 */
export const INITIAL_FOOTER_HEIGHT = 150;
export const MAX_TOTAL_FILE_SIZE = 5 * 1024 * 1024; // 5MB in bytes
export const MAX_FILE_SIZE_MB = 5;

/**
 * Normalize conversation messages from API response
 * @param {Object} conversationData - Raw conversation data from API
 * @returns {Array} Normalized messages array
 */
export function normalizeConversationMessages(conversationData) {
  if (!conversationData || !Array.isArray(conversationData.messages)) {
    return [];
  }

  const normalized = [...conversationData.messages]
    .sort((a, b) => {
      if (typeof a.sequence === 'number' && typeof b.sequence === 'number') {
        return a.sequence - b.sequence;
      }
      const aTime = new Date(a?.created_at ?? 0).getTime();
      const bTime = new Date(b?.created_at ?? 0).getTime();
      return aTime - bTime;
    })
    .flatMap((messageItem) => {
      const isAssistant = messageItem.role === 'assistant';
      const rawContent = isAssistant
        ? (messageItem.content ?? '')
        : (messageItem.message ?? messageItem.content ?? '');
      const contentPieces = Array.isArray(rawContent) ? rawContent : [rawContent];

      return contentPieces
        .map((contentPiece, index) => {
          let text = contentPiece;

          if (typeof text === 'object' && text !== null) {
            try {
              text = JSON.stringify(text);
            } catch (error) {
              console.error('Failed to stringify conversation message content', error);
              text = '';
            }
          } else if (typeof text !== 'string') {
            text = text == null ? '' : String(text);
          }

          if (!text) {
            return null;
          }

          return {
            id:
              (contentPieces.length === 1
                ? messageItem.id
                : `${messageItem.id || conversationData.id}-${index}`) ||
              `${conversationData.id}-${messageItem.sequence ?? messageItem.created_at ?? Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            sender: isAssistant ? 'agent' : 'user',
            data: text,
            model: messageItem.metadata?.model,
            error: false,
          };
        })
        .filter(Boolean);
    });

  return normalized;
}

/**
 * Calculate total size of selected files
 * @param {Array} selectedFiles - Array of file objects
 * @returns {number} Total size in bytes
 */
export function calculateTotalFileSize(selectedFiles) {
  return selectedFiles.reduce((sum, fileObj) => sum + fileObj.file.size, 0);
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
    // Don't store fileRef (File object) - it's non-serializable for Redux
    // File data will be loaded on-demand or stored as base64 after upload
    preview: fileObj.preview, // Keep preview URL for images
    uploadProgress: 0,
    uploadStatus: 'uploading',
  };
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
      size: size,
    });
    cumulativeBytes += size;
  });

  return (progressEvent) => {
    if (progressEvent.total) {
      const totalUploaded = progressEvent.loaded;

      // Calculate progress for each file based on uploaded bytes
      const updatedAttachments = fileAttachmentsInfo.map((f, idx) => {
        const range = fileRanges[idx];
        let fileProgress = 0;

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
          uploadStatus:
            fileProgress === 100 ? 'completed' : fileProgress > 0 ? 'uploading' : 'idle',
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
    if (msg.fileAttachments && Array.isArray(msg.fileAttachments)) {
      msg.fileAttachments.forEach((attachment) => {
        if (attachment?.preview && attachment.preview.startsWith('blob:')) {
          URL.revokeObjectURL(attachment.preview);
        }
      });
    }
  });
}

/**
 * Generate active conversation label
 * @param {string} conversationId - Conversation ID
 * @param {Array} conversationHistory - Conversation history items
 * @returns {string|null} Formatted label or null
 */
export function getActiveConversationLabel(conversationId, conversationHistory) {
  if (!conversationId) return null;
  
  const matchedHistory = conversationHistory.find((item) => item.id === conversationId);
  if (matchedHistory?.text) {
    return matchedHistory.text;
  }
  
  const idLabel = String(conversationId);
  return `Conversation ${idLabel.slice(0, 6)}...`;
}

/**
 * Sort and filter conversation history
 * @param {Array} conversations - Raw conversations data
 * @param {string} agentId - Agent ID to filter by
 * @param {string} userId - User ID to filter by (optional)
 * @param {number} limit - Maximum number of items to return
 * @returns {Array} Sorted and filtered conversation history
 */
export function processConversationHistory(conversations, agentId, userId = null, limit = 3) {
  return conversations
    .filter((conversation) => {
      const matchesAgent = conversation?.agent_id === agentId;
      const matchesUser = userId ? conversation?.user_id === userId : true;
      return matchesAgent && matchesUser;
    })
    .sort((a, b) => {
      const aTime = new Date(a?.updated_at ?? a?.created_at ?? 0).getTime();
      const bTime = new Date(b?.updated_at ?? b?.created_at ?? 0).getTime();
      return bTime - aTime;
    })
    .slice(0, limit)
    .map((conversation) => ({
      id: conversation.id,
      text: conversation.title || 'New Chat',
    }));
}

/**
 * Lazy load file data as base64
 * @param {File} fileRef - File reference
 * @returns {Promise<string>} Base64 encoded file data
 */
export async function lazyLoadFileData(fileRef) {
  return new Promise((resolve, reject) => {
    // eslint-disable-next-line no-undef
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = (event) => {
      console.error('Failed to read file with FileReader', {
        error: event?.target?.error,
      });
      reject(event);
    };
    reader.readAsDataURL(fileRef);
  });
}
