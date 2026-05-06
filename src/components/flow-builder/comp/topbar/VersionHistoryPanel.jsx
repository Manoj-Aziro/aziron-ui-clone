import { History } from 'lucide-react';

export function VersionHistoryPanel({
  open,
  position,
  versionHistory = [],
  onRestoreVersion,
  onClose,
}) {
  if (!open) return null;

  return (
    <div
      data-version-panel
      className="fixed z-[9999] w-[min(92vw,340px)] overflow-hidden rounded-xl border border-border bg-card shadow-xl dark:border-border dark:bg-[#111827]"
      style={{
        top: position.top,
        left: position.left,
        boxShadow: '0 12px 40px rgba(0,0,0,0.14), 0 4px 12px rgba(0,0,0,0.06)',
      }}
    >
      <div className="flex items-center gap-2 border-b border-border px-3 py-2.5 dark:border-[#334155]">
        <History size={14} className="text-muted-foreground" aria-hidden />
        <span className="text-xs font-semibold text-foreground dark:text-[#f8fafc]">
          Version history
        </span>
      </div>
      <div className="max-h-[min(50vh,280px)] overflow-y-auto p-2">
        {versionHistory.length === 0 ? (
          <p className="px-2 py-6 text-center text-xs leading-relaxed text-muted-foreground">
            No saved revisions yet. Edit the flow and press Save (⌘S) to store a new version.
          </p>
        ) : (
          <ul className="space-y-1" role="listbox">
            {versionHistory.map((version) => (
              <li key={version.id}>
                <div className="flex flex-col gap-1.5 rounded-lg border border-transparent px-2 py-2 hover:bg-muted/50 dark:hover:bg-slate-950/80">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground dark:text-[#f8fafc]">
                        {version.label}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        {version.savedAt
                          ? new Date(version.savedAt).toLocaleString(undefined, {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })
                          : (version.date ?? '—')}
                        {typeof version.stepCount === 'number'
                          ? ` · ${version.stepCount} steps`
                          : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="flex-shrink-0 rounded-md border border-border bg-card px-2 py-1 text-[10px] font-medium text-foreground transition-colors hover:bg-muted dark:border-border dark:bg-[#1e293b] dark:text-[#f8fafc]"
                      onClick={() => {
                        onRestoreVersion?.(version);
                        onClose?.();
                      }}
                    >
                      Restore
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
