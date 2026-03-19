import { Copy, Edit, RefreshCw, Share2, Check } from 'lucide-react';
import PropTypes from 'prop-types';

import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useClipboard } from '@/hooks/use-clipboard';
import { cn } from '@/lib/utils';

/**
 * MessageActionBar - Shows contextual actions for chat messages
 * User messages: Edit, Copy
 * Agent messages: Copy, Retry, Share
 */
export function MessageActionBar({
  message,
  isAgentMessage,
  onEdit,
  onRetry,
  onShare,
  className,
  allMessages = [],
}) {
  const { copyToClipboard, isCopied } = useClipboard();

  // Extract message content
  const getMessageContent = () => {
    // For flow messages (model: 'flow' or 'flow-notification'), collect all related messages
    const isFlowMessage = message?.model === 'flow' || message?.model === 'flow-notification';

    if (isFlowMessage && allMessages.length > 0) {
      // Find the current message index
      const currentIndex = allMessages.findIndex((msg) => msg.id === message.id);

      if (currentIndex !== -1) {
        // Look backwards to find the previous user message
        let startIndex = currentIndex;
        for (let i = currentIndex - 1; i >= 0; i--) {
          if (allMessages[i]?.sender === 'user') {
            startIndex = i + 1; // Start from the message after the user message
            break;
          }
        }

        // Collect all agent messages from startIndex to currentIndex (or until next user message)
        const flowMessages = [];
        for (let i = startIndex; i <= currentIndex; i++) {
          const msg = allMessages[i];
          if (
            msg?.sender === 'agent' &&
            (msg?.model === 'flow-notification' || msg?.model === 'flow')
          ) {
            flowMessages.push(msg);
          } else if (msg?.sender === 'user') {
            // Stop if we hit another user message
            break;
          }
        }

        if (flowMessages.length > 0) {
          // Concatenate all flow notification messages
          return flowMessages
            .map((msg) => {
              if (typeof msg?.data === 'string') return msg.data;
              if (typeof msg?.content === 'string') return msg.content;
              return '';
            })
            .filter((content) => content.trim())
            .join('\n\n');
        }
      }
    }

    // Default: return single message content
    if (typeof message?.data === 'string') {
      return message.data;
    }
    if (typeof message?.content === 'string') {
      return message.content;
    }
    return '';
  };

  const handleCopy = async () => {
    const content = getMessageContent();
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

  const handleShare = async () => {
    const content = getMessageContent();

    // Try native share API first (mobile)
    if (navigator?.share && content) {
      try {
        await navigator.share({
          text: content,
          title: 'Share Message',
        });
        return;
      } catch (err) {
        // User cancelled or share not supported, fall through to custom handler
        if (err.name !== 'AbortError') {
          console.error('Share failed:', err);
        }
      }
    }

    // Fallback to custom share handler
    if (typeof onShare === 'function') {
      onShare(message);
    }
  };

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
                    >
                      <Edit className="h-3 w-3" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="text-xs">
                    Edit
                  </TooltipContent>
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
                    >
                      <RefreshCw className="h-3 w-3" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="text-xs">
                    Retry
                  </TooltipContent>
                </Tooltip>
              )}

              {/* Share Button - Agent messages only */}
              {isAgentMessage && (typeof onShare === 'function' || navigator?.share) && (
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
              )}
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
  onShare: PropTypes.func,
  className: PropTypes.string,
  allMessages: PropTypes.array,
};

export default MessageActionBar;
