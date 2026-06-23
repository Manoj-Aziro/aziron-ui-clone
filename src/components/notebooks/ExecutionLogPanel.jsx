/* eslint-env browser */
import { useState } from 'react';
import { Copy, Check, Download, FileText } from 'lucide-react';
import { toast } from 'sonner';

const MAX_INLINE = 50_000; // last N chars rendered inline; full log still downloadable

export function ExecutionLogPanel({ run }) {
  const [copied, setCopied] = useState(false);
  const log = String(run?.stdout || '');
  const inline = log.length > MAX_INLINE ? log.slice(-MAX_INLINE) : log;
  const truncated = log.length > MAX_INLINE;
  const shortId =
    String(run?.id || '')
      .replace(/-/g, '')
      .slice(-8) || 'run';

  const handleCopy = async () => {
    if (!log) return;
    try {
      await navigator.clipboard.writeText(log);
      setCopied(true);
      toast.success('Log copied to clipboard');
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error('Copy failed');
    }
  };

  const handleDownload = () => {
    if (!log) return;
    try {
      const blob = new Blob([log], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `execution-${shortId}.log`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      toast.error('Download failed');
    }
  };

  return (
    <div className="rounded-lg border border-border overflow-hidden">
      <div className="flex items-center gap-2 px-3 py-2 bg-muted/40 border-b">
        <FileText className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
        <span className="text-xs font-semibold text-foreground">Execution log</span>
        {log && (
          <span className="text-[10px] font-mono text-muted-foreground tabular-nums">
            {(log.length / 1024).toFixed(1)} KB
            {truncated && ` · showing last ${(MAX_INLINE / 1024).toFixed(0)} KB`}
          </span>
        )}
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={handleCopy}
            disabled={!log}
            title="Copy full log"
            className="flex items-center gap-1 px-2 py-1 rounded text-[11px] border border-zinc-500/30 text-muted-foreground hover:text-foreground hover:border-zinc-500/60 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={!log}
            title={`Download as execution-${shortId}.log`}
            className="flex items-center gap-1 px-2 py-1 rounded text-[11px] border border-zinc-500/30 text-muted-foreground hover:text-foreground hover:border-zinc-500/60 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <Download className="h-3 w-3" /> Download
          </button>
        </div>
      </div>
      {log ? (
        <pre className="m-0 p-3 bg-[#0a0a0a] text-emerald-400 text-xs font-mono whitespace-pre-wrap leading-relaxed overflow-x-auto max-h-96">
          {truncated && (
            <span className="text-yellow-400/80">
              … {(log.length - MAX_INLINE).toLocaleString()} earlier chars hidden — use Download to
              get the full log …{'\n'}
            </span>
          )}
          {inline}
        </pre>
      ) : (
        <div className="p-4 text-xs italic text-muted-foreground">
          No combined log recorded for this run.
        </div>
      )}
    </div>
  );
}
