import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { CellEditor } from './CellEditor';
import { CellToolbar } from './CellToolbar';

export function MarkdownCellV2({
  cell,
  onChange,
  onDelete,
  onMoveUp,
  onMoveDown,
  onAIOpen,
  isFirst,
  isLast,
  readOnly = false,
  hideToolbar = false,
}) {
  const [editing, setEditing] = useState(!readOnly && !cell.source);

  const handleSourceChange = (next) => {
    onChange({ ...cell, source: next });
  };

  return (
    <div className="group rounded-lg border border-border overflow-hidden transition-colors hover:border-green-500/50 focus-within:border-green-500/70">
      {!hideToolbar && (
        <CellToolbar
          type="markdown"
          isFirst={isFirst}
          isLast={isLast}
          onMoveUp={onMoveUp}
          onMoveDown={onMoveDown}
          onAIOpen={onAIOpen}
          onDelete={onDelete}
          markdownEditing={editing}
          onToggleMarkdownEdit={readOnly ? undefined : () => setEditing((v) => !v)}
        />
      )}

      {editing && !readOnly ? (
        <CellEditor
          value={cell.source}
          onChange={handleSourceChange}
          language="markdown"
          autoFocus
        />
      ) : (
        <div className="prose prose-sm dark:prose-invert max-w-none px-5 py-4 min-h-[3rem]">
          {cell.source ? (
            <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
              {cell.source}
            </ReactMarkdown>
          ) : (
            <p className="text-muted-foreground text-sm italic m-0">
              Empty cell — click <strong>Edit</strong> to add content.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
