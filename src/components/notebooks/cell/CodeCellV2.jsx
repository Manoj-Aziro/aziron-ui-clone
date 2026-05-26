import { useRef, useState } from 'react';
import { CellEditor } from './CellEditor';
import { CellToolbar } from './CellToolbar';
import { CellStatusTape } from './CellStatusTape';
import { CellOutput } from './CellOutput';

export function CodeCellV2({
  cell,
  onChange,
  onDelete,
  onMoveUp,
  onMoveDown,
  onRun,
  onAIOpen,
  isFirst,
  isLast,
  running,
  output,
  onFixWithAI,
  readOnly = false,
  hideToolbar = false,
}) {
  const editorRef = useRef(null);
  const [errorLine, setErrorLine] = useState(null);

  const handleSourceChange = (next) => {
    onChange({ ...cell, source: next });
  };

  const handleJumpToLine = (line) => {
    setErrorLine(line);
    editorRef.current?.scrollToLine(line);
  };

  return (
    <div className="group rounded-lg border border-zinc-700 overflow-hidden bg-zinc-950 transition-colors hover:border-blue-500/50 focus-within:border-blue-500/70">
      {!hideToolbar && (
        <CellToolbar
          type="code"
          running={running}
          isFirst={isFirst}
          isLast={isLast}
          onMoveUp={onMoveUp}
          onMoveDown={onMoveDown}
          onAIOpen={onAIOpen}
          onDelete={onDelete}
          onRun={onRun}
        />
      )}

      <div className="flex">
        <CellStatusTape
          status={output?.status ?? (running ? 'running' : null)}
          startedAt={output?.startedAt}
          finishedAt={output?.finishedAt}
          execCount={output?.execCount}
        />
        <div className="flex-1 min-w-0">
          <CellEditor
            ref={editorRef}
            value={cell.source}
            onChange={readOnly ? undefined : handleSourceChange}
            language="python"
            readOnly={readOnly}
            onRun={readOnly ? undefined : onRun}
            onRunStay={readOnly ? undefined : onRun}
            errorLine={errorLine}
          />
        </div>
      </div>

      <CellOutput
        output={output}
        running={running}
        onJumpToLine={handleJumpToLine}
        onFixWithAI={readOnly || !onFixWithAI ? null : (tb) => onFixWithAI(cell, tb)}
      />
    </div>
  );
}
