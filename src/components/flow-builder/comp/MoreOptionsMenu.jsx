import { Download, GitFork, Settings2, Share2, Trash2 } from 'lucide-react';
import PropTypes from 'prop-types';
import { PopoverContent } from '@/components/ui/popover';

export function MoreOptionsMenu({
  canFork,
  onFork,
  onExport,
  onShare,
  onSettings,
  onDelete,
  canDelete = true,
}) {
  return (
    <PopoverContent
      align="end"
      sideOffset={4}
      className="w-[200px] overflow-hidden rounded-[10px] p-0"
    >
      {canFork && (
        <button
          type="button"
          onClick={onFork}
          className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm text-foreground transition-colors hover:bg-muted"
        >
          <GitFork size={14} className="text-muted-foreground" /> Fork
        </button>
      )}
      <button
        type="button"
        onClick={onExport}
        className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm text-foreground transition-colors hover:bg-muted"
      >
        <Download size={14} className="text-muted-foreground" /> Export as JSON
      </button>

      <div className="h-px bg-muted" />

      <button
        type="button"
        onClick={onShare}
        className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm text-foreground transition-colors hover:bg-muted"
      >
        <Share2 size={14} className="text-muted-foreground" /> Share
      </button>

      <div className="h-px bg-muted" />

      <button
        type="button"
        onClick={onSettings}
        className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm text-foreground transition-colors hover:bg-muted"
      >
        <Settings2 size={14} className="text-muted-foreground" /> Settings
      </button>
      {canDelete && (
        <button
          type="button"
          onClick={onDelete}
          className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm text-destructive transition-colors hover:bg-destructive/10"
        >
          <Trash2 size={14} /> Delete
        </button>
      )}
    </PopoverContent>
  );
}

MoreOptionsMenu.propTypes = {
  canFork: PropTypes.bool,
  onFork: PropTypes.func,
  onExport: PropTypes.func.isRequired,
  onShare: PropTypes.func.isRequired,
  onSettings: PropTypes.func.isRequired,
  onDelete: PropTypes.func,
  canDelete: PropTypes.bool,
};
