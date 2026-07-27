import PropTypes from 'prop-types';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight } from 'lucide-react';

import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

import { SourceFavicon } from './SourceFavicon';

const MAX_PREVIEW_FAVICONS = 3;
const HOVER_OPEN_DELAY_MS = 120;
const HOVER_CLOSE_DELAY_MS = 120;

const getCountLabel = (count) => `${count} ${count === 1 ? 'source' : 'sources'}`;

const getFirstSourceLabel = (sources) => {
  const firstSource = sources[0];
  return firstSource?.title || firstSource?.domain || firstSource?.url || 'Source';
};

const getSourceProviderLabel = (source) => source?.domain || source?.title || 'Source';

const getSourceTitleLabel = (source) => source?.title || source?.domain || 'Source';

const formatSourceDate = (value) => {
  if (!value || typeof value !== 'string') {
    return null;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
    year: 'numeric',
  }).format(date);
};

const getDisplayLabel = (sources, labelVariant) => {
  if (labelVariant === 'aggregate') {
    return 'Sources';
  }

  if (labelVariant === 'first-source') {
    return getFirstSourceLabel(sources);
  }

  return getCountLabel(sources.length);
};

/**
 * Perplexity-style "N sources" pill shown beneath an assistant response: a small
 * button with a stack of source favicons and a count. Clicking it calls `onOpen`,
 * which the host wires to open the shared sources panel. Expects an
 * already-normalized, de-duplicated list (see `normalizeSources`); renders
 * nothing when empty so callers can mount it unconditionally.
 */
export const SourceCitations = memo(function SourceCitations({
  sources,
  onOpen,
  className,
  labelVariant = 'count',
}) {
  const safeSources = Array.isArray(sources) ? sources : [];
  const [previewOpen, setPreviewOpen] = useState(false);
  const [activeSourceIndex, setActiveSourceIndex] = useState(0);
  const openTimerRef = useRef(null);
  const closeTimerRef = useRef(null);
  const shouldShowPreview = labelVariant === 'first-source';

  const clearOpenTimer = useCallback(() => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
  }, []);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const openPreview = useCallback(() => {
    clearOpenTimer();
    clearCloseTimer();
    setPreviewOpen(true);
  }, [clearCloseTimer, clearOpenTimer]);

  const scheduleOpenPreview = useCallback(() => {
    clearOpenTimer();
    clearCloseTimer();
    openTimerRef.current = setTimeout(() => {
      setPreviewOpen(true);
      openTimerRef.current = null;
    }, HOVER_OPEN_DELAY_MS);
  }, [clearCloseTimer, clearOpenTimer]);

  const scheduleClosePreview = useCallback(() => {
    clearOpenTimer();
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => {
      setPreviewOpen(false);
    }, HOVER_CLOSE_DELAY_MS);
  }, [clearCloseTimer, clearOpenTimer]);

  const handlePillClick = useCallback(
    (event) => {
      if (shouldShowPreview) {
        event.preventDefault();
        openPreview();
        return;
      }

      onOpen?.();
    },
    [onOpen, openPreview, shouldShowPreview]
  );

  useEffect(() => {
    if (activeSourceIndex >= safeSources.length) {
      setActiveSourceIndex(0);
    }
  }, [activeSourceIndex, safeSources.length]);

  useEffect(() => {
    if (!previewOpen) {
      setActiveSourceIndex(0);
    }
  }, [previewOpen]);

  useEffect(
    () => () => {
      clearOpenTimer();
      clearCloseTimer();
    },
    [clearCloseTimer, clearOpenTimer]
  );

  if (safeSources.length === 0) {
    return null;
  }

  const overflowCount = labelVariant === 'first-source' ? safeSources.length - 1 : 0;
  const activeSource = safeSources[activeSourceIndex] || safeSources[0];
  const maxFavicons = labelVariant === 'first-source' ? 1 : MAX_PREVIEW_FAVICONS;
  const sourcesForPill = labelVariant === 'first-source' ? [activeSource] : safeSources;
  const previewFavicons = sourcesForPill
    .filter((source) => source.url || source.domain)
    .slice(0, maxFavicons);
  const displayLabel =
    labelVariant === 'first-source'
      ? getFirstSourceLabel(sourcesForPill)
      : getDisplayLabel(safeSources, labelVariant);
  const formattedDate = formatSourceDate(activeSource?.date);
  const isPreviewActive = shouldShowPreview && previewOpen;

  const pill = (
    <button
      type="button"
      data-testid="source-citations"
      onClick={handlePillClick}
      onMouseEnter={shouldShowPreview ? scheduleOpenPreview : undefined}
      onMouseLeave={shouldShowPreview ? scheduleClosePreview : undefined}
      onFocus={shouldShowPreview ? openPreview : undefined}
      onBlur={shouldShowPreview ? scheduleClosePreview : undefined}
      aria-label={
        shouldShowPreview
          ? `Preview ${safeSources.length} ${safeSources.length === 1 ? 'source' : 'sources'}`
          : `Show ${safeSources.length} ${safeSources.length === 1 ? 'source' : 'sources'}`
      }
      className={cn(
        'inline-flex max-w-full items-center gap-2 rounded-full py-1 pl-1.5 pr-3',
        'transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
        'w-fit',
        isPreviewActive
          ? 'border border-foreground bg-foreground text-background hover:bg-foreground/90'
          : labelVariant === 'aggregate'
            ? // The aggregate "Sources" pill sits inline with the chat actions, so it
              // reads as one of them — no outline, just a subtle hover.
              'bg-muted/40 text-muted-foreground hover:bg-muted'
            : 'border border-border bg-muted/40 text-muted-foreground hover:bg-muted',
        shouldShowPreview &&
          !isPreviewActive &&
          'hover:border-foreground hover:bg-foreground hover:text-background',
        className
      )}
    >
      <span className="flex items-center -space-x-1.5">
        {previewFavicons.length > 0 ? (
          previewFavicons.map((source, index) => (
            <span
              key={source.dedupeKey || `${source.domain}-${index}`}
              className="flex h-4 w-4 items-center justify-center overflow-hidden rounded-full border border-background bg-muted"
            >
              <SourceFavicon
                url={source.url}
                domain={source.domain}
                className="h-3 w-3 rounded-full"
              />
            </span>
          ))
        ) : (
          <BookOpen className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
        )}
      </span>
      <span
        className={cn(
          'min-w-0 text-xs font-medium text-current',
          labelVariant === 'first-source' && 'max-w-24 truncate'
        )}
      >
        {displayLabel}
      </span>
      {overflowCount > 0 && (
        <span className="flex-shrink-0 text-xs font-medium text-current">+{overflowCount}</span>
      )}
    </button>
  );

  if (!shouldShowPreview) {
    return pill;
  }

  return (
    <Popover open={previewOpen} onOpenChange={setPreviewOpen}>
      <PopoverTrigger asChild>{pill}</PopoverTrigger>
      <PopoverContent
        data-testid="source-citation-preview"
        align="start"
        side="bottom"
        sideOffset={8}
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onMouseEnter={openPreview}
        onMouseLeave={scheduleClosePreview}
        onFocusCapture={openPreview}
        className="w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl p-0 shadow-lg duration-150 ease-out"
      >
        <div className="flex items-center justify-between bg-muted/40 px-3 py-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Previous source"
              disabled={safeSources.length <= 1 || activeSourceIndex === 0}
              onClick={() => setActiveSourceIndex((index) => Math.max(0, index - 1))}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Next source"
              disabled={safeSources.length <= 1 || activeSourceIndex === safeSources.length - 1}
              onClick={() =>
                setActiveSourceIndex((index) => Math.min(safeSources.length - 1, index + 1))
              }
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <span className="text-xs text-muted-foreground">
            {activeSourceIndex + 1}/{safeSources.length}
          </span>
        </div>
        <div className="space-y-3 px-4 py-4">
          <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
            <SourceFavicon
              url={activeSource?.url}
              domain={activeSource?.domain}
              className="h-4 w-4 rounded-full"
            />
            <span className="min-w-0 break-words">{getSourceProviderLabel(activeSource)}</span>
          </div>

          {activeSource?.url ? (
            <a
              href={activeSource.url}
              target="_blank"
              rel="noopener noreferrer"
              className="block whitespace-normal break-words text-sm font-semibold leading-snug text-foreground hover:underline"
            >
              {getSourceTitleLabel(activeSource)}
            </a>
          ) : (
            <p className="whitespace-normal break-words text-sm font-semibold leading-snug text-foreground">
              {getSourceTitleLabel(activeSource)}
            </p>
          )}

          {(formattedDate || activeSource?.page) && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {formattedDate && <span>{formattedDate}</span>}
              {formattedDate && activeSource?.page && <span aria-hidden="true">/</span>}
              {activeSource?.page && <span>Page {activeSource.page}</span>}
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
});

SourceCitations.propTypes = {
  sources: PropTypes.arrayOf(PropTypes.object),
  onOpen: PropTypes.func,
  className: PropTypes.string,
  labelVariant: PropTypes.oneOf(['count', 'first-source', 'aggregate']),
};

export default SourceCitations;
