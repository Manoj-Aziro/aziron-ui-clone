import { Download, GitFork, Settings2, Share2, Trash2 } from 'lucide-react';

export function MoreOptionsMenu({
  open,
  position,
  canFork,
  onFork,
  onExport,
  onShare,
  onSettings,
  onDelete,
}) {
  if (!open) return null;

  return (
    <div
      data-menu="true"
      className="fixed z-[9999] w-[200px] overflow-hidden rounded-[10px] border border-border bg-card shadow-xl dark:border-border dark:bg-[#111827]"
      style={{
        top: position.top,
        left: position.left,
        boxShadow: '0 8px 24px rgba(0,0,0,0.12), 0 2px 8px rgba(0,0,0,0.06)',
      }}
    >
      {canFork && (
        <button
          onClick={onFork}
          className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm text-foreground transition-colors hover:bg-background dark:text-[#f8fafc] dark:hover:bg-slate-950"
        >
          <GitFork size={14} className="text-muted-foreground dark:text-muted-foreground" /> Fork
        </button>
      )}
      <button
        onClick={onExport}
        className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm text-foreground transition-colors hover:bg-background dark:text-[#f8fafc] dark:hover:bg-slate-950"
      >
        <Download size={14} className="text-muted-foreground dark:text-muted-foreground" />
        Export as JSON
      </button>

      <div className="h-px bg-muted dark:bg-[#334155]" />

      <button
        onClick={onShare}
        className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm text-foreground transition-colors hover:bg-background dark:text-[#f8fafc] dark:hover:bg-slate-950"
      >
        <Share2 size={14} className="text-muted-foreground dark:text-muted-foreground" /> Share
      </button>

      <div className="h-px bg-muted dark:bg-[#334155]" />

      <button
        onClick={onSettings}
        className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm text-foreground transition-colors hover:bg-background dark:text-[#f8fafc] dark:hover:bg-slate-950"
      >
        <Settings2 size={14} className="text-muted-foreground dark:text-muted-foreground" />
        Settings
      </button>
      <button
        onClick={onDelete}
        className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm text-[#ef4444] transition-colors hover:bg-[#fef2f2]"
      >
        <Trash2 size={14} /> Delete
      </button>
    </div>
  );
}
