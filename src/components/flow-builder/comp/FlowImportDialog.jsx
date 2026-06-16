import { useCallback, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, FileJson, Loader2, Upload } from 'lucide-react';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import DropZone from '@/components/drop-zone';
import { parseAndValidateBackendFlowImport, summarizeImportedFlow } from '@/lib/flowJsonImport';

const MAX_BYTES = 2 * 1024 * 1024; // 2 MB

/**
 * Dialog to import a flow from a JSON file (drag/drop or browse) or pasted JSON,
 * matching the backend create-flow schema. On confirm, hands the validated flow
 * object to `onImport` so the caller can open it in the builder for review.
 */
export function FlowImportDialog({ open, onOpenChange, onImport }) {
  const [tab, setTab] = useState('upload');
  const [fileName, setFileName] = useState(null);
  const [parsed, setParsed] = useState(null); // { flow, warnings }
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  const resetState = useCallback(() => {
    setFileName(null);
    setParsed(null);
    setError(null);
    setBusy(false);
  }, []);

  const validateText = useCallback((text) => {
    try {
      const result = parseAndValidateBackendFlowImport(text);
      setParsed(result);
      setError(null);
    } catch (err) {
      setParsed(null);
      setError(typeof err?.message === 'string' ? err.message : 'Import failed — check the JSON.');
    }
  }, []);

  const handleFiles = useCallback(
    async (files) => {
      const file = Array.isArray(files) ? files[0] : files?.[0];
      if (!file) return;

      setParsed(null);
      if (!file.name.endsWith('.json') && file.type !== 'application/json') {
        setFileName(file.name);
        setError('Only .json files are supported.');
        return;
      }
      if (file.size > MAX_BYTES) {
        setFileName(file.name);
        setError('File too large — use a JSON file under 2 MB.');
        return;
      }

      setBusy(true);
      setFileName(file.name);
      try {
        const text = await file.text();
        validateText(text);
      } catch {
        setError('Could not read the file.');
      } finally {
        setBusy(false);
      }
    },
    [validateText]
  );

  const handlePasteChange = useCallback(
    (event) => {
      const text = event.target.value;
      setFileName(null);
      if (!text.trim()) {
        setParsed(null);
        setError(null);
        return;
      }
      validateText(text);
    },
    [validateText]
  );

  const handleTabChange = useCallback(
    (next) => {
      setTab(next);
      resetState();
      if (inputRef.current) inputRef.current.value = '';
    },
    [resetState]
  );

  const handleOpenChange = useCallback(
    (next) => {
      if (busy) return;
      if (!next) {
        resetState();
        setTab('upload');
        if (inputRef.current) inputRef.current.value = '';
      }
      onOpenChange?.(next);
    },
    [busy, onOpenChange, resetState]
  );

  const handleConfirm = useCallback(() => {
    if (!parsed?.flow) return;
    onImport?.(parsed.flow);
    resetState();
    setTab('upload');
    if (inputRef.current) inputRef.current.value = '';
    onOpenChange?.(false);
  }, [onImport, onOpenChange, parsed, resetState]);

  const summary = parsed?.flow ? summarizeImportedFlow(parsed.flow) : null;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileJson className="size-4 text-muted-foreground" aria-hidden />
            Import flow from JSON
          </DialogTitle>
          <DialogDescription>
            Upload or paste a flow definition. It opens in the builder so you can review and edit
            before saving.
          </DialogDescription>
        </DialogHeader>

        <Tabs value={tab} onValueChange={handleTabChange} className="mt-2">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="upload">Upload file</TabsTrigger>
            <TabsTrigger value="paste">Paste JSON</TabsTrigger>
          </TabsList>

          <TabsContent value="upload">
            <DropZone onDrop={handleFiles} disabled={busy}>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="flex w-full cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed border-muted-foreground/30 p-8 text-center transition-colors hover:border-primary/50"
              >
                {busy ? (
                  <Loader2 className="size-7 animate-spin text-muted-foreground" aria-hidden />
                ) : (
                  <Upload className="size-7 text-muted-foreground" aria-hidden />
                )}
                {fileName ? (
                  <span className="text-sm font-medium text-foreground">{fileName}</span>
                ) : (
                  <span className="text-sm text-muted-foreground">
                    Drag &amp; drop a <code>.json</code> flow file, or click to browse
                  </span>
                )}
              </button>
            </DropZone>
            <input
              ref={inputRef}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(event) => {
                handleFiles(event.target.files);
                event.target.value = '';
              }}
            />
          </TabsContent>

          <TabsContent value="paste">
            <Textarea
              placeholder='Paste flow JSON here, e.g. { "name": "My flow", "nodes": [ ... ], "connections": [ ... ] }'
              className="min-h-[180px] font-mono text-xs"
              isError={Boolean(error)}
              onChange={handlePasteChange}
            />
          </TabsContent>
        </Tabs>

        {error && (
          <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            <AlertCircle className="mt-0.5 size-4 flex-shrink-0" aria-hidden />
            <span>{error}</span>
          </div>
        )}

        {parsed?.flow && (
          <div className="flex flex-col gap-2">
            <div className="flex items-start gap-2 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="mt-0.5 size-4 flex-shrink-0" aria-hidden />
              <span>
                <span className="font-medium">{parsed.flow.name}</span> — {summary.nodeCount} node
                {summary.nodeCount === 1 ? '' : 's'}, {summary.connectionCount} connection
                {summary.connectionCount === 1 ? '' : 's'}.
              </span>
            </div>
            {parsed.warnings?.length > 0 && (
              <ul className="space-y-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                {parsed.warnings.map((warning, index) => (
                  <li key={index}>{warning}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <DialogFooter className="mt-2">
          <Button variant="ghost" onClick={() => handleOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={handleConfirm} disabled={!parsed?.flow || busy}>
            Import &amp; open in builder
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default FlowImportDialog;
