import { useEffect } from 'react';
import { FileCode, AlertTriangle } from 'lucide-react';

// Read-only view of the generated overlay files.
export default function CodeView({
  files,
  filesError,
  selectedFilePath,
  selectedFileContent,
  onSelect,
}) {
  useEffect(() => {
    if (!selectedFilePath && files && files.length > 0) {
      onSelect(files[0].path);
    }
  }, [files, selectedFilePath, onSelect]);

  if (filesError) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
        <AlertTriangle className="h-5 w-5 text-amber-500" />
        Failed to load files: {filesError}
      </div>
    );
  }

  if (!files || files.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        No generated files yet — create or refine a dashboard first.
      </div>
    );
  }

  const active = files.find((f) => f.path === selectedFilePath);
  const content = selectedFileContent ?? active?.content ?? '';

  return (
    <div className="flex h-full">
      <aside className="w-60 shrink-0 overflow-y-auto border-r bg-muted/30 p-2">
        {files.map((f) => (
          <button
            key={f.path}
            type="button"
            onClick={() => onSelect(f.path)}
            className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs ${
              f.path === selectedFilePath ? 'bg-primary/10 text-primary' : 'hover:bg-muted'
            }`}
          >
            <FileCode className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate font-mono">{f.path}</span>
          </button>
        ))}
      </aside>
      <div className="flex-1 overflow-auto bg-[#0b0d12]">
        <pre className="p-4 text-xs leading-relaxed text-slate-200">
          <code>{content}</code>
        </pre>
      </div>
    </div>
  );
}
