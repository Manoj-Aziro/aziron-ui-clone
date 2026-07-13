import { History } from 'lucide-react';
import PropTypes from 'prop-types';

import { PopoverContent } from '@/components/ui/popover';

export function VersionHistoryPanel({ versionHistory = [], onRestoreVersion, onClose }) {
  return (
    <PopoverContent
      align="start"
      sideOffset={8}
      className="w-[min(92vw,270px)] overflow-hidden rounded-xl p-0"
    >
      <div className="flex items-center gap-2 border-b border-border px-3 py-2.5">
        <History size={14} className="text-muted-foreground" aria-hidden />
        <span className="text-xs font-semibold text-foreground">Version history</span>
      </div>
      <div className="max-h-[min(50vh,280px)] overflow-y-auto p-2">
        {versionHistory.length === 0 ? (
          <p className="px-2 py-6 text-center text-xs leading-relaxed text-muted-foreground">
            No saved revisions yet. Edit the flow and press Save (⌘S) to store a new version.
          </p>
        ) : (
          <ul className="space-y-1">
            {versionHistory.map((version) => (
              <li key={version.id}>
                <div className="flex flex-col gap-1.5 rounded-lg border border-transparent px-2 py-2 hover:bg-muted/50">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground">{version.label}</p>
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
                      className="flex-shrink-0 rounded-md border border-border bg-card px-2 py-1 text-[10px] font-medium text-foreground transition-colors hover:bg-muted"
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
    </PopoverContent>
  );
}

VersionHistoryPanel.propTypes = {
  versionHistory: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
      label: PropTypes.string,
      savedAt: PropTypes.oneOfType([
        PropTypes.string,
        PropTypes.number,
        PropTypes.instanceOf(Date),
      ]),
      date: PropTypes.string,
      stepCount: PropTypes.number,
    })
  ),
  onRestoreVersion: PropTypes.func,
  onClose: PropTypes.func,
};
