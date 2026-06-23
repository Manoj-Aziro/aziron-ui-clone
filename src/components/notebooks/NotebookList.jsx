import { useState } from 'react';
import { FileCode2, Trash2, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { UploadDialog } from './UploadDialog';
import { DeleteNotebookDialog } from './DeleteNotebookDialog';

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function NotebookList({
  notebooks,
  loading,
  selectedName,
  onSelect,
  onRefresh,
  onEditInJupyter,
  onDeleted,
}) {
  const [uploadOpen, setUploadOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-3 py-2 border-b">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Notebooks
        </span>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setUploadOpen(true)}
          className="h-7 px-2 text-xs"
        >
          + Upload
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="space-y-1 p-2">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : notebooks.length === 0 ? (
          <div className="p-4 text-center text-sm text-muted-foreground">
            No notebooks yet. Upload a <code>.py</code> or <code>.ipynb</code> file to get started.
          </div>
        ) : (
          <ul className="divide-y">
            {notebooks.map((nb) => (
              <li
                key={nb.name}
                onClick={() => onSelect(nb)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onSelect(nb);
                  }
                }}
                role="button"
                tabIndex={0}
                className={`flex items-center gap-2 px-3 py-2 cursor-pointer hover:bg-muted/50 transition-colors ${
                  selectedName === nb.name ? 'bg-muted' : ''
                }`}
              >
                <FileCode2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{nb.name}</p>
                  <p className="text-xs text-muted-foreground">{formatBytes(nb.size_bytes)}</p>
                </div>
                <button
                  type="button"
                  title="Edit in JupyterLab"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEditInJupyter?.(nb);
                  }}
                  className="shrink-0 text-muted-foreground hover:text-blue-500 transition-colors"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Delete notebook"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDeleteTarget(nb.name);
                  }}
                  className="shrink-0 text-muted-foreground hover:text-destructive transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <UploadDialog
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        onUploaded={() => {
          onRefresh();
          setUploadOpen(false);
        }}
      />
      <DeleteNotebookDialog
        open={!!deleteTarget}
        onOpenChange={(v) => {
          if (!v) setDeleteTarget(null);
        }}
        notebookName={deleteTarget ?? ''}
        onDeleted={() => {
          const deletedName = deleteTarget;
          setDeleteTarget(null);
          onDeleted?.(deletedName);
          onRefresh();
        }}
      />
    </div>
  );
}
