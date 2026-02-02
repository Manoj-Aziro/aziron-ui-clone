const parseFileSize = (value) => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string') {
    const parsed = parseInt(value, 10);
    if (!Number.isNaN(parsed)) {
      return parsed;
    }
  }
  return 0;
};

export const createDocumentPreviewAdaptiveCard = ({
  documentData,
  metadata: metadataOverride,
  fileName: fileNameOverride,
  fileSize: fileSizeOverride,
  fileType: fileTypeOverride,
  originalFileBase64,
} = {}) => {
  const metadata = metadataOverride || documentData?.metadata || {};
  const fileName =
    fileNameOverride ||
    metadata.title ||
    metadata.filename ||
    documentData?.filename ||
    'Document';
  const resolvedSize = parseFileSize(fileSizeOverride ?? metadata.size ?? metadata.fileSize ?? 0);
  const baseType =
    fileTypeOverride ||
    metadata.filetype ||
    (metadata.type === 'resume' ? 'application/pdf' : metadata.type) ||
    'application/pdf';
  const fileType = typeof baseType === 'string' ? baseType : 'application/pdf';

  const downloadData = {
    name: fileName,
    type: fileType,
    size: resolvedSize,
    data: documentData,
    metadata,
  };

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
                text: `${Math.max(1, Math.round(resolvedSize / 1024))} KB`,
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
              parsedData: downloadData,
            },
          },
          {
            type: 'Action.Submit',
            title: 'Preview',
            data: {
              action: 'preview',
              parsedData: downloadData,
              originalFile: originalFileBase64
                ? {
                    name: fileName,
                    type: fileType,
                    data: originalFileBase64,
                    size: resolvedSize,
                  }
                : undefined,
            },
          },
        ],
      },
    ],
  };

  return adaptiveCard;
};
