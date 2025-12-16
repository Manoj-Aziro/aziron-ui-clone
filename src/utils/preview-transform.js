/**
 * Utility functions for transforming preview viewType content into adaptive cards
 */

/**
 * Parse content string and check if it has preview viewType
 * Handles markdown code blocks and double-stringified JSON
 *
 * @param {string} content - The content string to parse
 * @returns {{ hasPreview: boolean, documentData: object | null }}
 */
export function parsePreviewContent(content) {
  if (!content) {
    return { hasPreview: false, documentData: null };
  }

  try {
    // Remove markdown code block syntax (```json ... ```) if present
    let cleanedContent = content.trim();
    cleanedContent = cleanedContent.replace(/^```json\s*/i, '').replace(/\s*```$/, '');

    let contentObj = JSON.parse(cleanedContent);

    // Handle double-stringified JSON
    if (typeof contentObj === 'string') {
      try {
        contentObj = JSON.parse(contentObj);
      } catch (secondParseError) {
        // Not double-stringified, continue with original
      }
    }

    // Check if it has preview viewType
    if (contentObj?.metadata?.viewType === 'preview') {
      return { hasPreview: true, documentData: contentObj };
    }
  } catch (parseError) {
    // Content is not JSON or doesn't have the structure
  }

  return { hasPreview: false, documentData: null };
}

/**
 * Create an adaptive card for document preview with Download and Preview buttons
 *
 * @param {object} options - Configuration options
 * @param {object} options.documentData - The parsed document data
 * @param {object} options.file - Optional file object with name, size, type
 * @param {string} options.fileBase64 - Optional base64 encoded file data
 * @returns {object} Adaptive card object
 */
export function createPreviewAdaptiveCard({ documentData, file = null, fileBase64 = null }) {
  const metadata = documentData?.metadata || {};
  const fileName = metadata?.title || file?.name || 'document.pdf';
  const fileSize = file?.size || 0;
  const fileType =
    metadata?.type === 'resume' ? 'application/pdf' : file?.type || 'application/pdf';

  console.log('check file size - documentData', documentData);
  console.log('check file size - file', file);

  const adaptiveCard = {
    type: 'AdaptiveCard',
    $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
    version: '1.3',
    body: [
      {
        type: 'ColumnSet',
        columns: [
          {
            type: 'Column',
            width: 'auto',
            items: [
              {
                type: 'TextBlock',
                text: '📄',
                size: 'Large',
              },
            ],
          },
          {
            type: 'Column',
            width: 'stretch',
            items: [
              {
                type: 'TextBlock',
                text: fileName || 'Document',
                weight: 'Bolder',
                wrap: true,
              },
              {
                type: 'TextBlock',
                text: fileSize
                  ? `${Math.round(fileSize / 1024)} KB`
                  : metadata?.author || metadata?.type || 'Document',
                isSubtle: true,
                size: 'Small',
                wrap: true,
              },
            ],
          },
        ],
      },
      {
        type: 'ActionSet',
        actions: [
          {
            type: 'Action.Submit',
            title: 'Download',
            data: {
              action: 'download',
              parsedData: {
                name: fileName,
                type: fileType,
                size: fileSize || undefined,
                data: documentData,
                metadata: metadata,
              },
            },
          },
          {
            type: 'Action.Submit',
            title: 'Preview',
            data: {
              action: 'preview',
              parsedData: {
                name: fileName,
                type: fileType,
                size: fileSize || undefined,
                data: documentData,
                metadata: metadata,
              },
              originalFile: fileBase64
                ? {
                    name: fileName,
                    type: fileType,
                    data: fileBase64,
                    size: fileSize,
                  }
                : undefined,
            },
          },
        ],
      },
    ],
  };

  return adaptiveCard;
}

/**
 * Create an error adaptive card for failed document processing
 *
 * @param {object} options - Error options
 * @param {string} options.fileName - Name of the file
 * @param {string} options.errorDetails - Error message details
 * @param {boolean} options.isNetworkError - Whether it's a network error
 * @param {number} options.statusCode - HTTP status code if available
 * @returns {object} Error adaptive card object
 */
export function createErrorAdaptiveCard({
  fileName,
  errorDetails,
  isNetworkError = false,
  statusCode = null,
}) {
  let errorMessage;
  let helpText;

  const docFailureMsg = `Failed to process "${fileName}".`;
  if (isNetworkError) {
    errorMessage = `${docFailureMsg} Network error occurred while communicating with the server.`;
    helpText = 'Please check your internet connection and try again.';
  } else if (statusCode) {
    errorMessage = `${docFailureMsg} Something went wrong!`;
    helpText = 'Please try again or contact support if the issue persists.';
  } else {
    errorMessage = `${docFailureMsg} ${errorDetails || 'The document could not be parsed.'}`;
    helpText = 'Please try uploading the document again or contact support if the issue persists.';
  }

  return {
    type: 'AdaptiveCard',
    $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
    version: '1.3',
    body: [
      {
        type: 'TextBlock',
        text: '⚠️ Document Processing Failed',
        weight: 'Bolder',
        size: 'Medium',
        wrap: true,
      },
      {
        type: 'TextBlock',
        text: errorMessage,
        wrap: true,
        spacing: 'Small',
      },
      {
        type: 'TextBlock',
        text: helpText,
        wrap: true,
        spacing: 'Small',
        isSubtle: true,
      },
    ],
  };
}

/**
 * Transform a message with preview viewType into an adaptive card message
 * Used for conversation history messages
 *
 * @param {object} message - The message object to transform
 * @returns {object} Transformed message or original if not preview type
 */
export function transformMessageToPreviewCard(message) {
  if (!message || message.sender !== 'agent' || !message.data) {
    return message;
  }

  const { hasPreview, documentData } = parsePreviewContent(message.data);

  if (!hasPreview) {
    return message;
  }

  const adaptiveCard = createPreviewAdaptiveCard({ documentData });

  return {
    ...message,
    data: JSON.stringify({ payload: adaptiveCard }),
  };
}
