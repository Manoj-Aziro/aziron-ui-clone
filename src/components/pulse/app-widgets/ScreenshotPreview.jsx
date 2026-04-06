import { useState } from 'react';
import { Maximize2, Clipboard, ClipboardCheck, ChevronDown, ChevronRight, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * ScreenshotPreview — displays a base64 PNG build-canvas screenshot with
 * an AI-review score badge, collapsible suggestions, and fullscreen view.
 *
 * Props:
 *   data         {string}   base64 PNG (no data URI prefix)
 *   stage        {string}   "draft" | "live"
 *   score        {number|null}  0–100, null = still reviewing
 *   observations {string}   2-sentence summary from AppPreviewAgent
 *   suggestions  {string[]} 1-3 actionable improvement items
 *   captionLabel {string}   optional override for the stage caption
 *   isReviewing  {boolean}  show skeleton while POST /preview-screenshot is in-flight
 */
export default function ScreenshotPreview({
  data,
  stage = 'draft',
  score = null,
  observations = '',
  suggestions = [],
  captionLabel,
  isReviewing = false,
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [suggestionsVisible, setSuggestionsVisible] = useState(true);

  const src = data ? `data:image/png;base64,${data}` : null;

  const scoreBadgeClass =
    score === null
      ? 'bg-muted text-muted-foreground'
      : score >= 80
      ? 'bg-emerald-500 text-white'
      : score >= 50
      ? 'bg-amber-400 text-black'
      : 'bg-red-500 text-white';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(src ?? '');
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore clipboard errors */
    }
  };

  if (!src) return null;

  return (
    <>
      {/* ── Thumbnail card ─────────────────────────────────────────────── */}
      <div className="relative rounded-xl border border-border shadow-md overflow-hidden bg-black/10 group">
        {/* Screenshot image */}
        <img
          src={src}
          alt={`UI preview – ${stage}`}
          className="w-full object-cover object-top max-h-48"
        />

        {/* Score badge */}
        <span
          className={cn(
            'absolute top-2 right-2 text-xs font-semibold px-2 py-0.5 rounded-full',
            scoreBadgeClass,
          )}
        >
          {score === null ? (isReviewing ? 'Reviewing…' : 'QA: –') : `QA: ${score}`}
        </span>

        {/* Action bar (visible on hover) */}
        <div className="absolute bottom-0 left-0 right-0 flex items-center justify-between px-2 py-1 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity">
          <span className="text-xs text-white/70">
            {captionLabel ?? `Stage: ${stage}`}
          </span>
          <div className="flex gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 text-white/80 hover:text-white"
              onClick={handleCopy}
              title="Copy data URI"
            >
              {copied ? <ClipboardCheck className="h-3.5 w-3.5" /> : <Clipboard className="h-3.5 w-3.5" />}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 text-white/80 hover:text-white"
              onClick={() => setOpen(true)}
              title="Fullscreen"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {/* Reviewing skeleton overlay */}
        {isReviewing && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/60 backdrop-blur-sm">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              AI is reviewing…
            </div>
          </div>
        )}
      </div>

      {/* ── Caption ──────────────────────────────────────────────────────── */}
      {observations && (
        <p className="text-xs text-muted-foreground mt-1 px-1 line-clamp-2">{observations}</p>
      )}

      {/* ── Suggestions list ──────────────────────────────────────────── */}
      {suggestions.length > 0 && (
        <div className="mt-1">
          <button
            onClick={() => setSuggestionsVisible((v) => !v)}
            className="flex items-center gap-1 text-xs text-amber-500 hover:text-amber-400 font-medium"
          >
            {suggestionsVisible ? (
              <ChevronDown className="h-3 w-3" />
            ) : (
              <ChevronRight className="h-3 w-3" />
            )}
            {suggestions.length} suggestion{suggestions.length > 1 ? 's' : ''}
          </button>
          {suggestionsVisible && (
            <ul className="mt-1 space-y-0.5 pl-2">
              {suggestions.map((s, i) => (
                <li key={i} className="flex items-start gap-1.5 text-xs text-muted-foreground">
                  <span className="mt-0.5 h-1.5 w-1.5 rounded-full bg-amber-400 shrink-0" />
                  {s}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* ── Fullscreen Dialog ─────────────────────────────────────────── */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-4xl p-2">
          <DialogHeader className="px-2 pt-2 pb-1">
            <div className="flex items-center gap-2">
              <DialogTitle className="text-sm">Preview — {captionLabel ?? stage}</DialogTitle>
              {score !== null && (
                <Badge className={cn('text-xs', scoreBadgeClass)}>QA: {score}</Badge>
              )}
            </div>
          </DialogHeader>
          <img src={src} alt="Full-size UI preview" className="w-full h-auto rounded-lg" />
          {observations && (
            <p className="text-xs text-muted-foreground px-1 pb-2">{observations}</p>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
