import { fileRegistry } from '@/redux/slices/chat/fileRegistry';
import { VITAL_EVENTS_GROUPS } from './constants';

/**
 * Utility functions for Agent Chat Sidebar
 */

/**
 * Helper function to extract reasoning from thinking event content
 */
function extractReasoning(content) {
  if (!content || typeof content !== 'string') {
    return content;
  }

  try {
    // Try to find JSON block in the content
    const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch && jsonMatch[1]) {
      const parsed = JSON.parse(jsonMatch[1].trim());
      if (parsed.reasoning) {
        return parsed.reasoning;
      }
    }

    // Try to find JSON object directly
    const objectMatch = content.match(/\{[\s\S]*\}/);
    if (objectMatch) {
      const parsed = JSON.parse(objectMatch[0]);
      if (parsed.reasoning) {
        return parsed.reasoning;
      }
    }
  } catch (error) {
    // If parsing fails, return original content
    console.debug('Failed to extract reasoning from content:', error);
  }

  return content;
}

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
      const isTool = messageItem.role === 'tool';
      const isUser = messageItem.role === 'user';

      const rawContent =
        isAssistant || isTool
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

          // Convert API format {{variable}} to display format /variable for user messages
          const displayText = isUser ? text.replace(/\{\{([a-zA-Z0-9_-]+)\}\}/g, '/$1') : text;

          return {
            id:
              (contentPieces.length === 1
                ? messageItem.id
                : `${messageItem.id || conversationData.id}-${index}`) ||
              `${conversationData.id}-${messageItem.sequence ?? messageItem.created_at ?? Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            sender: isUser ? 'user' : 'agent',
            data: displayText,
            model: messageItem.metadata?.model || 'stream-event', // Mark events for grouping
            error: false,
            metadata: messageItem.metadata, // Preserve metadata for event detection
            role: messageItem.role, // Preserve role for tool detection
          };
        })
        .filter(Boolean);
    });

  // Remove consecutive duplicate user messages
  const deduplicated = normalized.reduce((acc, current, index) => {
    if (index === 0) {
      acc.push(current);
      return acc;
    }

    const previous = acc[acc.length - 1];

    // Skip if current message is a duplicate of the previous one
    // (both are user messages with the same content)
    const isDuplicate =
      current.sender === 'user' && previous.sender === 'user' && current.data === previous.data;

    if (!isDuplicate) {
      acc.push(current);
    }

    return acc;
  }, []);

  // Group events by their association with user messages
  return groupConversationEvents(deduplicated);
}

/**
 * Group thinking and tool events by their association with user messages
 * @param {Array} messages - Normalized messages array
 * @returns {Array} Messages with grouped events
 */
function groupConversationEvents(messages) {
  const result = [];
  let currentUserMessageIndex = -1;
  const eventGroupsByMessage = {}; // Structure: { messageIndex: { eventType: [events] } }

  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];

    // Track the current user message index
    if (msg.sender === 'user') {
      currentUserMessageIndex = i;
      result.push(msg);
      continue;
    }

    // Check if this is a thinking event (metadata.event_type === 'thinking')
    const isThinkingEvent = msg.sender === 'agent' && msg.metadata?.event_type === 'thinking';

    // Check if this is a tool event (role === 'tool')
    const isToolEvent = msg.role === 'tool';

    let eventType;
    if (isThinkingEvent) {
      eventType = VITAL_EVENTS_GROUPS.REASONING;
    } else if (isToolEvent) {
      eventType = VITAL_EVENTS_GROUPS.TOOL_CALL;
    } else {
      eventType = VITAL_EVENTS_GROUPS.AGENT_ANSWER;
    }

    // If this is an actual agent response (not an event), add it directly
    if (eventType === VITAL_EVENTS_GROUPS.AGENT_ANSWER) {
      result.push(msg);
      continue;
    }

    // Group events by their associated user message and event type
    if (!eventGroupsByMessage[currentUserMessageIndex]) {
      eventGroupsByMessage[currentUserMessageIndex] = {};
    }
    if (!eventGroupsByMessage[currentUserMessageIndex][eventType]) {
      eventGroupsByMessage[currentUserMessageIndex][eventType] = [];
    }
    eventGroupsByMessage[currentUserMessageIndex][eventType].push(msg);
  }

  // Create grouped event objects and insert them after their associated user message
  const finalResult = [];
  for (let i = 0; i < result.length; i++) {
    finalResult.push(result[i]);

    // If this is a user message and has associated events, add the grouped events
    const messageIndex = messages.indexOf(result[i]);
    if (result[i].sender === 'user' && eventGroupsByMessage[messageIndex]) {
      // Add thinking events first (if any)
      if (eventGroupsByMessage[messageIndex][VITAL_EVENTS_GROUPS.REASONING]) {
        const thinkingEvents = eventGroupsByMessage[messageIndex][VITAL_EVENTS_GROUPS.REASONING];
        finalResult.push({
          type: `${VITAL_EVENTS_GROUPS.REASONING}-group`,
          eventType: VITAL_EVENTS_GROUPS.REASONING,
          id: `${VITAL_EVENTS_GROUPS.REASONING}-group-${messageIndex}-${thinkingEvents[0].id}`,
          eventGroupSteps: thinkingEvents.map((step) => ({
            id: step.id,
            content: extractReasoning(step.data),
            timestamp: step.metadata?.timestamp,
          })),
        });
      }

      // Then add tool execution events (if any)
      if (eventGroupsByMessage[messageIndex][VITAL_EVENTS_GROUPS.TOOL_CALL]) {
        const toolEvents = eventGroupsByMessage[messageIndex][VITAL_EVENTS_GROUPS.TOOL_CALL];
        finalResult.push({
          type: `${VITAL_EVENTS_GROUPS.TOOL_CALL}-group`,
          eventType: VITAL_EVENTS_GROUPS.TOOL_CALL,
          id: `${VITAL_EVENTS_GROUPS.TOOL_CALL}-group-${messageIndex}-${toolEvents[0].id}`,
          eventGroupSteps: toolEvents.map((step) => ({
            id: step.id,
            content: step.data,
            timestamp: step.metadata?.timestamp,
          })),
        });
      }
    }
  }

  return finalResult;
}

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

      // Log progress for debugging in development mode only
      if (import.meta.env.DEV) {
        console.log(
          'Upload progress:',
          updatedAttachments.map((a) => `${a.name}: ${a.uploadProgress}%`).join(', ')
        );
      }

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
 * @param {Object} fileInfo - File metadata for error logging
 * @returns {Promise<string>} Base64 encoded file data
 */
export async function lazyLoadFileData(fileRef, fileInfo = {}) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = (event) => {
      console.error('Failed to read file with FileReader', {
        fileName: fileInfo.name,
        fileType: fileInfo.type,
        error: event?.target?.error,
      });
      reject(event);
    };
    reader.readAsDataURL(fileRef);
  });
}

/**
 * Handle file preview - supports multiple data sources
 * Supports both pre-loaded base64 data and lazy loading from File objects
 * @param {Object} fileAttachment - File attachment object
 * @param {boolean} isDev - Development mode flag for logging
 * @returns {Promise<Object>} Preview data or error
 */
export async function handleFilePreview(fileAttachment, isDev = false) {
  let fileData = fileAttachment.data;

  // If no base64 data, try to get from registry using fileRefId
  if (!fileData) {
    let fileRef = null;
    if (fileAttachment.fileRefId) {
      fileRef = fileRegistry.get(fileAttachment.fileRefId);
    } else if (fileAttachment.fileRef) {
      // Fallback to direct fileRef for backward compatibility
      fileRef = fileAttachment.fileRef;
    }

    // Convert File to base64 if we have a fileRef
    if (fileRef) {
      try {
        fileData = await lazyLoadFileData(fileRef, {
          name: fileAttachment.name,
          type: fileAttachment.type,
        });
      } catch (error) {
        if (isDev) {
          console.error('File preview lazy load failed:', error);
        }
        return {
          success: false,
          error: {
            title: `Failed to load preview for "${fileAttachment.name}". The file may be corrupted or inaccessible.`,
            description: 'Try re-uploading the file or contact support if the issue persists.',
          },
        };
      }
    }
  }

  // Check if we have any data source available
  if (!fileData) {
    return {
      success: false,
      error: {
        title: `Unable to preview "${fileAttachment.name}". File data not available.`,
        description: 'File previews require file data or a file reference.',
      },
    };
  }

  return {
    success: true,
    data: {
      originalFile: {
        name: fileAttachment.name,
        type: fileAttachment.type,
        data: fileData,
        size: fileAttachment.size,
      },
      convertedData: null,
      showOriginal: true,
    },
  };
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
      'flex flex-1 flex-col gap-4 mx-auto w-full max-w-5xl',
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
      'flex-1 min-h-0 overflow-y-auto px-4 py-4',
      isExpanded ? 'lg:px-8' : undefined
    ),
    quickPromptsOuter: cn('px-4 py-3 lg:border-sidebar-border', isExpanded ? 'lg:px-8' : undefined),
    quickPromptsInner: cn(
      'space-y-2 mx-auto w-full max-w-5xl',
      shouldShowPreviewPanel ? 'lg:mx-0' : undefined
    ),
    footer: cn(
      'border-t border-b border-l border-r border-border/60 rounded-lg lg:border-sidebar-border m-2'
    ),
    footerInner: cn(
      'relative flex items-stretch gap-2 mx-auto w-full max-w-5xl h-full',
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
