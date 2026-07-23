import PropTypes from 'prop-types';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';

import { useAppDispatch } from '@/hooks/useRedux';
import { useResizableLayout } from '@/hooks/use-resizable-layout';
import { cn } from '@/lib/utils';
import { openDocumentPreview } from '@/redux/slices/documentPreviewSlice';
import { fileRegistry } from '@/redux/slices/chat/fileRegistry';
import fileUploadService from '@/services/fileUploadService';
import { handleFilePreview } from '../agent/utils';
import { useFlowBuilderContext } from '../flow-builder/useFlowBuilderContext';

import FilePreviewThumbnail from '../agent/FilePreviewThumbnail';
import MessageActionBar from './MessageActionBar';
import MentionText from './MentionText';

const resolveContent = (message) => {
  if (typeof message?.data === 'string') {
    return message.data;
  }

  if (typeof message?.content === 'string') {
    return message.content;
  }

  return '';
};

const buildUserMessageBadgeMentions = (message) => {
  const metadata = message?.metadata;
  if (!metadata || typeof metadata !== 'object') {
    return [];
  }

  const mentions = [];
  const content = resolveContent(message);
  const attachedAgentName =
    typeof metadata.attachedAgentName === 'string' ? metadata.attachedAgentName.trim() : '';
  const getContentLabel = (name) => {
    const slashLabel = `/${name}`;
    const dollarLabel = `$${name}`;
    return content.includes(dollarLabel) ? dollarLabel : slashLabel;
  };
  const pushMention = ({ name, type }) => {
    const label = typeof name === 'string' ? name.trim() : '';
    if (!label) {
      return;
    }

    const displayLabel = label.replace(/^[/$]/, '');
    if (
      mentions.some(
        (mention) =>
          mention.type === type && mention.displayLabel.toLowerCase() === displayLabel.toLowerCase()
      )
    ) {
      return;
    }

    mentions.push({
      displayLabel,
      label: getContentLabel(displayLabel),
      type,
    });
  };

  if (attachedAgentName) {
    pushMention({ name: attachedAgentName, type: 'agent' });
  }

  if (Array.isArray(metadata.skillNames)) {
    metadata.skillNames.forEach((name) => {
      pushMention({ name, type: 'skill' });
    });
  }

  if (Array.isArray(metadata.skills)) {
    metadata.skills.forEach((skill) => {
      pushMention({ name: skill?.name ?? skill?.title ?? skill?.slug, type: 'skill' });
    });
  }

  return mentions;
};

export const UserMessageItem = memo(function UserMessageItem({
  message,
  vaultKeys = [],
  onEdit,
  onRetry,
  onShare,
  allMessages,
  agentName,
  showActions = true,
  onFileAttachmentClick,
}) {
  const dispatch = useAppDispatch();
  const flowBuilderCtx = useFlowBuilderContext();
  const resizableLayout = useResizableLayout();
  const closePan = resizableLayout?.closePan ?? flowBuilderCtx?.closePan;
  const isFullWidth = resizableLayout?.isFullWidth ?? flowBuilderCtx?.isFullWidth ?? false;

  const content = resolveContent(message);
  const badgeMentions = useMemo(() => buildUserMessageBadgeMentions(message), [message]);
  const rawFileAttachments = message?.fileAttachments;
  const fileAttachments = useMemo(
    () => (Array.isArray(rawFileAttachments) ? rawFileAttachments : []),
    [rawFileAttachments]
  );
  const hasFileAttachments = fileAttachments.length > 0;

  // Context files (sent via file_metadata_ids) have no local data. Fetch it lazily from the
  // server so thumbnails can render and click-to-preview works without a separate roundtrip.
  const [fetchedData, setFetchedData] = useState(() => new Map());
  const [fetchFailedIds, setFetchFailedIds] = useState(() => new Set());
  const resolvedAttachments = useMemo(() => {
    if (!fetchedData.size && !fetchFailedIds.size) return fileAttachments;
    return fileAttachments.map((att) => {
      if (fetchedData.has(att.fileMetadataId)) {
        return { ...att, ...fetchedData.get(att.fileMetadataId) };
      }
      if (fetchFailedIds.has(att.fileMetadataId)) {
        return { ...att, fetchError: true };
      }
      return att;
    });
  }, [fileAttachments, fetchedData, fetchFailedIds]);

  useEffect(() => {
    if (!fileAttachments.length) return;
    const toFetch = fileAttachments.filter((f) => f.isContext && !f.data && f.fileMetadataId);
    if (toFetch.length === 0) return;

    let cancelled = false;
    Promise.allSettled(
      toFetch.map((f) =>
        fileUploadService
          .getFileContent(f.fileMetadataId)
          .then((res) => ({ fileMetadataId: f.fileMetadataId, res }))
          .catch(() => ({ fileMetadataId: f.fileMetadataId, res: null }))
      )
    ).then((results) => {
      if (cancelled) return;
      const dataMap = new Map();
      const failedSet = new Set();
      results.forEach((r) => {
        const { fileMetadataId, res } = r.value;
        if (res?.base64_content && res?.content_type) {
          const { content_type, base64_content } = res;
          dataMap.set(fileMetadataId, {
            data: `data:${content_type};base64,${base64_content}`,
            type: content_type,
          });
        } else {
          failedSet.add(fileMetadataId);
        }
      });
      if (dataMap.size > 0) setFetchedData(dataMap);
      if (failedSet.size > 0) setFetchFailedIds(failedSet);
    });
    return () => {
      cancelled = true;
    };
  }, [fileAttachments]);

  const handleFileAttachmentClick = useCallback(
    async (fileAttachment) => {
      if (onFileAttachmentClick) {
        await onFileAttachmentClick(fileAttachment);
        return;
      }

      const result = await handleFilePreview(fileAttachment, import.meta.env.DEV);

      if (!result.success) {
        toast.error(result.error.title, {
          description: result.error.description,
        });
        return;
      }

      dispatch(openDocumentPreview(result.data));

      if (isFullWidth) {
        closePan?.();
      }
    },
    [dispatch, isFullWidth, closePan, onFileAttachmentClick]
  );

  return (
    <div
      className={cn(
        'flex w-full animate-in slide-in-from-bottom-4 fade-in duration-500 ease-out group',
        'justify-end'
      )}
    >
      <div className={cn('flex flex-col gap-1 mb-4 max-w-[80%] items-end')}>
        <div className="text-sm break-words text-primary-foreground w-full">
          {hasFileAttachments ? (
            <div className="flex flex-col gap-2 w-full items-end">
              <div className="flex flex-wrap gap-2 justify-end">
                {resolvedAttachments.map((fileAttachment, index) => {
                  // Get File object from registry if available
                  const file = fileAttachment.fileRefId
                    ? fileRegistry.get(fileAttachment.fileRefId)
                    : null;

                  // Create a fileObj structure compatible with FilePreviewThumbnail
                  const fileObj = {
                    id: fileAttachment.id || `file-${index}`,
                    name: fileAttachment.name || 'Unknown file',
                    size: fileAttachment.size || 0,
                    type: fileAttachment.type || '',
                    status: fileAttachment.uploadStatus || 'completed',
                    progress: fileAttachment.uploadProgress || 100,
                    error: fileAttachment.error,
                    fileRefId: fileAttachment.fileRefId,
                    data: fileAttachment.data,
                    preview: fileAttachment.preview,
                  };

                  return (
                    <div
                      role="button"
                      tabIndex={0}
                      className="border rounded p-2 cursor-pointer hover:bg-accent/50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                      key={`${message?.id ?? 'message'}-file-${index}`}
                      data-file-metadata-id={fileAttachment.fileMetadataId}
                      data-file-name={fileAttachment.name}
                      aria-label={`Open attachment ${fileAttachment.name || 'file'}`}
                      onClick={() => handleFileAttachmentClick(fileAttachment)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleFileAttachmentClick(fileAttachment);
                        }
                      }}
                    >
                      <FilePreviewThumbnail file={file} fileObj={fileObj} onRemove={null} />
                    </div>
                  );
                })}
              </div>
              {content.trim() && (
                <div className="rounded-lg bg-primary px-3 py-2 text-primary-foreground">
                  <MentionText text={content} vaultKeys={vaultKeys} badgeMentions={badgeMentions} />
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-lg bg-primary px-3 py-2 text-primary-foreground">
              <MentionText text={content} vaultKeys={vaultKeys} badgeMentions={badgeMentions} />
            </div>
          )}
        </div>

        {/* Abort info */}
        {message?.aborted && (
          <div className="flex items-center gap-1.5 px-2 py-1 text-xs text-muted-foreground">
            <span>Stopped generating</span>
          </div>
        )}

        {showActions && (
          <MessageActionBar
            message={message}
            isAgentMessage={false}
            onEdit={onEdit}
            onRetry={onRetry}
            onShare={onShare}
            allMessages={allMessages}
            agentName={agentName}
          />
        )}
      </div>
    </div>
  );
});

UserMessageItem.propTypes = {
  message: PropTypes.shape({
    id: PropTypes.string,
    sender: PropTypes.oneOf(['user', 'agent']),
    role: PropTypes.oneOf(['user', 'assistant']),
    data: PropTypes.string,
    content: PropTypes.string,
    error: PropTypes.bool,
    aborted: PropTypes.bool,
    metadata: PropTypes.object,
    model: PropTypes.string,
    fileAttachments: PropTypes.array,
  }).isRequired,
  vaultKeys: PropTypes.arrayOf(PropTypes.string),
  onEdit: PropTypes.func,
  onRetry: PropTypes.func,
  onShare: PropTypes.func,
  allMessages: PropTypes.array,
  agentName: PropTypes.string,
  showActions: PropTypes.bool,
  onFileAttachmentClick: PropTypes.func,
};

export default UserMessageItem;
