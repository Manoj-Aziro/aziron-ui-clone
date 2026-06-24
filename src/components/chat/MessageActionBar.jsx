import {
  Copy,
  Edit,
  RefreshCw,
  Check,
  MoreHorizontal,
  Brain,
  Loader2,
  Download,
} from 'lucide-react';
import PropTypes from 'prop-types';
import { useState, useCallback } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useClipboard } from '@/hooks/use-clipboard';
import { cn } from '@/lib/utils';
import { downloadMsgPair } from '@/utils/conversation-download-util';
import { KbHubSelectorPopoverContent } from '@/components/agent/KbHubSelectorPopoverContent';
import { fileRegistry } from '@/redux/slices/chat/fileRegistry';
import apiClient from '@/lib/apiClient';
import { queryClient } from '@/lib/queryUtils';
import {
  KHUB_RESOURCES,
  DEFAULT_CHUNK_OVERLAP,
  DEFAULT_CHUNK_SIZE,
  DEFAULT_EMBEDDING_MODEL,
  DEFAULT_EMBEDDING_PROVIDER,
} from '@/constants';

const isFlowMessage = (message) =>
  message?.model === 'flow' || message?.model === 'flow-notification';

const getSingleMessageContent = (message) => {
  if (typeof message?.data === 'string') {
    return message.data;
  }
  if (typeof message?.content === 'string') {
    return message.content;
  }
  return '';
};

const getFlowMessageStartIndex = (allMessages, currentIndex) => {
  for (let i = currentIndex - 1; i >= 0; i--) {
    if (allMessages[i]?.sender === 'user') {
      return i + 1;
    }
  }

  return currentIndex;
};

const collectFlowMessages = (allMessages, startIndex, currentIndex) => {
  const flowMessages = [];

  for (let i = startIndex; i <= currentIndex; i++) {
    const msg = allMessages[i];
    if (msg?.sender === 'user') {
      break;
    }
    if (msg?.sender === 'agent' && isFlowMessage(msg)) {
      flowMessages.push(msg);
    }
  }

  return flowMessages;
};

const getResolvedMessageContent = (message, allMessages) => {
  if (!isFlowMessage(message) || !allMessages?.length) {
    return getSingleMessageContent(message);
  }

  const currentIndex = allMessages.findIndex((msg) => msg.id === message.id);
  if (currentIndex === -1) {
    return getSingleMessageContent(message);
  }

  const startIndex = getFlowMessageStartIndex(allMessages, currentIndex);
  const flowMessages = collectFlowMessages(allMessages, startIndex, currentIndex);
  if (flowMessages.length === 0) {
    return getSingleMessageContent(message);
  }

  return flowMessages
    .map(getSingleMessageContent)
    .filter((content) => content.trim())
    .join('\n\n');
};

/**
 * MessageActionBar - Shows contextual actions for chat messages
 * User messages: Edit, Copy, (3-dot menu with KB save when files attached)
 * Agent messages: Copy, Retry, Share
 */
export function MessageActionBar({
  message,
  isAgentMessage,
  onEdit,
  onRetry,
  className,
  allMessages = [],
  fileAttachments = [],
  agentName = '',
}) {
  const { copyToClipboard, isCopied } = useClipboard();
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [popoverView, setPopoverView] = useState('menu'); // 'menu' | 'kb'
  const [isSaving, setIsSaving] = useState(false);
  const [isDownloadingMsgPair, setIsDownloadingExchange] = useState(false);

  const handlePopoverOpenChange = useCallback((open) => {
    setPopoverOpen(open);
    if (!open) setPopoverView('menu');
  }, []);

  const hasFiles = !isAgentMessage && fileAttachments.length > 0;

  const handleCopy = async () => {
    const content = getResolvedMessageContent(message, allMessages);
    if (content) {
      await copyToClipboard(content, {
        successMessage: 'Message copied to clipboard',
      });
    }
  };

  const handleEdit = () => {
    if (typeof onEdit === 'function') {
      onEdit(message);
    }
  };

  const handleRetry = () => {
    if (typeof onRetry === 'function') {
      onRetry(message);
    }
  };

  const handleDownloadMsgPair = async () => {
    setIsDownloadingExchange(true);
    try {
      await downloadMsgPair(message, allMessages, agentName || 'Conversation', agentName);
    } finally {
      setIsDownloadingExchange(false);
    }
  };

  const handleSaveAllToKb = useCallback(
    async (hubId, hub) => {
      const resolved = await Promise.all(
        fileAttachments.map(async (fa) => {
          // Prefer in-memory File object from registry
          if (fa.fileRefId) {
            const file = fileRegistry.get(fa.fileRefId);
            if (file) return file;
          }
          // Fall back to reconstructing from base64 data (present after abort)
          if (fa.data && fa.data.startsWith('data:')) {
            try {
              const res = await fetch(fa.data);
              const blob = await res.blob();
              return new File([blob], fa.name || 'file', { type: fa.type || blob.type });
            } catch {
              return null;
            }
          }
          return null;
        })
      );
      const filesToSave = resolved.filter(Boolean);

      if (filesToSave.length === 0) {
        toast.error('Files are no longer available for saving');
        handlePopoverOpenChange(false);
        return;
      }

      setIsSaving(true);
      handlePopoverOpenChange(false);

      try {
        const collectionName =
          hub?.collections?.[0]?.name || hub?.collection || 'default_collection';
        const formData = new FormData();
        formData.append('collection_name', collectionName);
        formData.append('embedding_provider', DEFAULT_EMBEDDING_PROVIDER);
        formData.append('embedding_model', DEFAULT_EMBEDDING_MODEL);
        formData.append('chunk_size', String(DEFAULT_CHUNK_SIZE));
        formData.append('chunk_overlap', String(DEFAULT_CHUNK_OVERLAP));
        filesToSave.forEach((file) => formData.append('files', file));

        await apiClient.post(`/api/v1/vectordb/${hubId}/upload/multiple`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });

        toast.success(
          `Saved ${filesToSave.length} file${filesToSave.length > 1 ? 's' : ''} to "${hub?.name ?? hubId}"`
        );
        queryClient.invalidateQueries({ queryKey: [KHUB_RESOURCES], refetchType: 'all' });
      } catch (err) {
        toast.error(
          err?.response?.data?.message || err?.message || 'Failed to save files to knowledge hub'
        );
      } finally {
        setIsSaving(false);
      }
    },
    [fileAttachments, handlePopoverOpenChange]
  );

  // Don't show actions for error messages
  if (message?.error) {
    return null;
  }

  return (
    <div
      className={cn(
        'transition-opacity duration-200',
        isAgentMessage ? 'opacity-100' : 'opacity-0 group-hover:opacity-100',
        className
      )}
    >
      <div className="relative">
        <div className={!isAgentMessage ? 'absolute right-0 bg-sidebar' : ''}>
          <TooltipProvider delayDuration={300}>
            <div className="flex items-center gap-1">
              {/* Copy Button - Always available */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 hover:bg-accent"
                    onClick={handleCopy}
                    aria-label="Copy message"
                    data-testid="message-action-copy"
                  >
                    {isCopied ? (
                      <Check className="h-3 w-3 text-green-500" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="text-xs">
                  {isCopied ? 'Copied!' : 'Copy'}
                </TooltipContent>
              </Tooltip>

              {/* Edit Button - User messages only */}
              {!isAgentMessage && typeof onEdit === 'function' && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 hover:bg-accent"
                      onClick={handleEdit}
                      aria-label="Edit message"
                      data-testid="message-action-edit"
                    >
                      <Edit className="h-3 w-3" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="text-xs">
                    Edit
                  </TooltipContent>
                </Tooltip>
              )}

              {/* 3-dot menu - User messages with file attachments only */}
              {hasFiles && (
                <Tooltip>
                  <Popover open={popoverOpen} onOpenChange={handlePopoverOpenChange}>
                    <TooltipTrigger asChild>
                      <PopoverTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 hover:bg-accent"
                          disabled={isSaving}
                          aria-label="File actions"
                        >
                          {isSaving ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <MoreHorizontal className="h-3 w-3" />
                          )}
                        </Button>
                      </PopoverTrigger>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" className="text-xs">
                      File actions
                    </TooltipContent>
                    <PopoverContent
                      align="end"
                      side="bottom"
                      sideOffset={4}
                      className={`${popoverView === 'kb' ? 'w-64' : 'w-52'} p-0 overflow-hidden`}
                    >
                      {popoverView === 'menu' ? (
                        <div className="py-1">
                          <button
                            type="button"
                            onClick={() => setPopoverView('kb')}
                            className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-accent transition-colors"
                          >
                            <Brain className="h-3.5 w-3.5 flex-shrink-0" />
                            Save all to Knowledge Hub
                          </button>
                        </div>
                      ) : (
                        <KbHubSelectorPopoverContent
                          selectedHubId={null}
                          onSelectHub={handleSaveAllToKb}
                          disabled={isSaving}
                        />
                      )}
                    </PopoverContent>
                  </Popover>
                </Tooltip>
              )}

              {/* Retry Button - Agent messages only */}
              {isAgentMessage && typeof onRetry === 'function' && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 hover:bg-accent"
                      onClick={handleRetry}
                      aria-label="Retry message"
                      data-testid="message-action-retry"
                    >
                      <RefreshCw className="h-3 w-3" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="text-xs">
                    Retry
                  </TooltipContent>
                </Tooltip>
              )}

              {/* Download message pair - Agent messages only */}
              {isAgentMessage && allMessages?.length > 0 && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 hover:bg-accent"
                      onClick={handleDownloadMsgPair}
                      disabled={isDownloadingMsgPair}
                      data-testid="message-action-download"
                    >
                      {isDownloadingMsgPair ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Download className="h-3 w-3" />
                      )}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="text-xs">
                    Download message
                  </TooltipContent>
                </Tooltip>
              )}

              {/* Share Button - Agent messages only */}
              {/* TODO: Temporarily commented. Uncomment when needed */}
              {/* {isAgentMessage && (typeof onShare === 'function' || navigator?.share) && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 hover:bg-accent"
                      onClick={handleShare}
                    >
                      <Share2 className="h-3 w-3" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="text-xs">
                    Share message
                  </TooltipContent>
                </Tooltip>
              )} */}
            </div>
          </TooltipProvider>
        </div>
      </div>
    </div>
  );
}

MessageActionBar.propTypes = {
  message: PropTypes.shape({
    id: PropTypes.string,
    data: PropTypes.string,
    content: PropTypes.string,
    error: PropTypes.bool,
    model: PropTypes.string,
    metadata: PropTypes.object,
  }).isRequired,
  isAgentMessage: PropTypes.bool.isRequired,
  onEdit: PropTypes.func,
  onRetry: PropTypes.func,
  className: PropTypes.string,
  allMessages: PropTypes.array,
  fileAttachments: PropTypes.array,
  agentName: PropTypes.string,
};

export default MessageActionBar;
