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
export function MessageActionBar({ message, isAgentMessage, onEdit, onRetry, onShare, className }) {
  const { copyToClipboard, isCopied } = useClipboard();

  // Extract message content
  const getMessageContent = () => {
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
  );
}

MessageActionBar.propTypes = {
  message: PropTypes.shape({
    id: PropTypes.string,
    data: PropTypes.string,
    content: PropTypes.string,
    error: PropTypes.bool,
  }).isRequired,
  isAgentMessage: PropTypes.bool.isRequired,
  onEdit: PropTypes.func,
  onRetry: PropTypes.func,
  onShare: PropTypes.func,
  className: PropTypes.string,
};

export default MessageActionBar;
