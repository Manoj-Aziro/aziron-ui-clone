import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';
import { Download, History, Loader2 } from 'lucide-react';
import PropTypes from 'prop-types';

export default function HistoryPopover({
  isHistoryOpen,
  setIsHistoryOpen,
  conversationHistory,
  handleHistorySelect,
  historyLoadingId,
  historyError,
  onDownloadHistoryItem,
  downloadingHistoryId,
  historyPage,
  setHistoryPage,
}) {
  const totalPages = conversationHistory.totalPages ?? 1;
  return (
    <Popover open={isHistoryOpen} onOpenChange={setIsHistoryOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Show history"
              data-testid="agent-chat-history"
              className="h-8 w-8"
            >
              <History className="h-4 w-4" />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="top">Show conversation history</TooltipContent>
      </Tooltip>

      <PopoverContent
        align="start"
        side="top"
        className="w-72 p-3"
        aria-label="Recent chat history"
        data-testid="agent-chat-history-panel"
      >
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase text-muted-foreground">Recent Topics</p>

          {/* List */}
          {conversationHistory.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading history...</p>
          ) : conversationHistory.error ? (
            <p className="text-sm text-destructive">{conversationHistory.error}</p>
          ) : conversationHistory.items.length > 0 ? (
            <div className="space-y-1">
              {conversationHistory.items.map((historyItem, index) => (
                <div
                  key={`${historyItem.id ?? 'history'}-${index}`}
                  className="flex items-center gap-1 rounded-md border border-transparent hover:border-border hover:bg-muted transition"
                >
                  <button
                    type="button"
                    onClick={() => handleHistorySelect(historyItem)}
                    disabled={historyLoadingId === historyItem.id}
                    className="flex flex-1 items-center min-w-0 p-2 text-left text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <span className="line-clamp-1 flex-1">{historyItem.text}</span>
                    {historyLoadingId === historyItem.id && (
                      <Loader2 className="ml-1 h-3.5 w-3.5 shrink-0 animate-spin text-muted-foreground" />
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label={`Download ${historyItem.text || 'conversation'}`}
                    disabled={downloadingHistoryId === historyItem.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDownloadHistoryItem?.(historyItem);
                    }}
                    className="shrink-0 p-1.5 rounded hover:bg-background/50 text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                  >
                    {downloadingHistoryId === historyItem.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No history yet.</p>
          )}
          {historyError ? <p className="text-xs text-destructive">{historyError}</p> : null}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-1 border-t border-border">
              <button
                type="button"
                onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                disabled={historyPage <= 1 || conversationHistory.isLoading}
                className="text-xs px-2 py-1 rounded hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed"
              >
                ← Prev
              </button>
              <span className="text-xs text-muted-foreground">
                {historyPage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setHistoryPage((p) => Math.min(totalPages, p + 1))}
                disabled={historyPage >= totalPages || conversationHistory.isLoading}
                className="text-xs px-2 py-1 rounded hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Next →
              </button>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

HistoryPopover.propTypes = {
  isHistoryOpen: PropTypes.bool.isRequired,
  setIsHistoryOpen: PropTypes.func.isRequired,
  conversationHistory: PropTypes.shape({
    items: PropTypes.arrayOf(
      PropTypes.shape({
        id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
        text: PropTypes.string,
      })
    ),
    isLoading: PropTypes.bool,
    error: PropTypes.string,
    page: PropTypes.number,
    totalPages: PropTypes.number,
    pageSize: PropTypes.number,
  }).isRequired,
  handleHistorySelect: PropTypes.func.isRequired,
  historyLoadingId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  historyError: PropTypes.string,
  onDownloadHistoryItem: PropTypes.func,
  downloadingHistoryId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  historyPage: PropTypes.number,
  setHistoryPage: PropTypes.func,
};
