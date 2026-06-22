import {
  Play,
  Loader2,
  ChevronUp,
  ChevronDown,
  Sparkles,
  Trash2,
  Code2,
  FileText,
  Pencil,
  Eye,
} from 'lucide-react';

export function CellToolbar({
  type,
  running,
  isFirst,
  isLast,
  onMoveUp,
  onMoveDown,
  onAIOpen,
  onDelete,
  onRun,
  markdownEditing,
  onToggleMarkdownEdit,
}) {
  const isMarkdown = type === 'markdown';

  return (
    <div
      className={`flex items-center gap-1.5 px-3 py-1.5 ${isMarkdown ? 'bg-muted/40 border-b' : 'bg-zinc-900 border-b border-zinc-800'}`}
    >
      <div className="flex items-center gap-1.5 shrink-0">
        <div
          className={`w-1.5 h-1.5 rounded-full ${isMarkdown ? 'bg-green-400' : 'bg-blue-400'}`}
        />
        {isMarkdown ? (
          <FileText className="h-3.5 w-3.5 text-green-500" />
        ) : (
          <Code2 className="h-3.5 w-3.5 text-blue-400" />
        )}
        <span
          className={`text-[10px] font-mono font-medium ${isMarkdown ? 'text-muted-foreground' : 'text-zinc-400'}`}
        >
          {isMarkdown ? 'markdown' : 'python'}
        </span>
      </div>
      <div className="ml-auto flex items-center gap-0.5">
        <button
          type="button"
          onClick={onMoveUp}
          disabled={isFirst}
          title="Move up"
          className="p-1 rounded hover:bg-zinc-700 text-zinc-500 hover:text-zinc-200 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronUp className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onMoveDown}
          disabled={isLast}
          title="Move down"
          className="p-1 rounded hover:bg-zinc-700 text-zinc-500 hover:text-zinc-200 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onAIOpen}
          title="AI Assist (⌘I)"
          className="p-1 rounded hover:bg-zinc-700 text-zinc-500 hover:text-indigo-400 transition-colors"
        >
          <Sparkles className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onDelete}
          title="Delete cell"
          className="p-1 rounded hover:bg-zinc-700 text-zinc-500 hover:text-red-400 transition-colors"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>

        {isMarkdown ? (
          <button
            type="button"
            onClick={onToggleMarkdownEdit}
            title={markdownEditing ? 'Preview' : 'Edit'}
            className="ml-1.5 flex items-center gap-1 px-2.5 py-1 rounded text-xs bg-green-600/15 hover:bg-green-600/25 text-green-600 dark:text-green-400 font-medium transition-colors"
          >
            {markdownEditing ? (
              <>
                <Eye className="h-3 w-3" /> Preview
              </>
            ) : (
              <>
                <Pencil className="h-3 w-3" /> Edit
              </>
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={onRun}
            disabled={running}
            title="Run this cell (Shift+Enter)"
            className="ml-1.5 flex items-center gap-1 px-2.5 py-1 rounded text-xs bg-blue-600 hover:bg-blue-500 text-white font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {running ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Play className="h-3 w-3 fill-current" />
            )}
            Run
          </button>
        )}
      </div>
    </div>
  );
}
