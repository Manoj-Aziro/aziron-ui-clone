import PropTypes from 'prop-types';
import { memo } from 'react';
import { BookOpen } from 'lucide-react';

import { cn } from '@/lib/utils';

import { SourceFavicon } from './SourceFavicon';

const MAX_PREVIEW_FAVICONS = 3;

/**
 * Perplexity-style "N sources" pill shown beneath an assistant response: a small
 * button with a stack of source favicons and a count. Clicking it calls `onOpen`,
 * which the host wires to open the shared sources panel. Expects an
 * already-normalized, de-duplicated list (see `normalizeSources`); renders
 * nothing when empty so callers can mount it unconditionally.
 */
export const SourceCitations = memo(function SourceCitations({ sources, onOpen, className }) {
  if (!Array.isArray(sources) || sources.length === 0) {
    return null;
  }

  const previewFavicons = sources
    .filter((source) => source.url || source.domain)
    .slice(0, MAX_PREVIEW_FAVICONS);

  return (
    <button
      type="button"
      data-testid="source-citations"
      onClick={onOpen}
      aria-label={`Show ${sources.length} ${sources.length === 1 ? 'source' : 'sources'}`}
      className={cn(
        'mt-3 inline-flex w-fit items-center gap-2 rounded-full border border-border bg-muted/40 py-1 pl-1.5 pr-3',
        'transition-colors hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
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
      <span className="text-xs font-medium text-muted-foreground">
        {sources.length} {sources.length === 1 ? 'source' : 'sources'}
      </span>
    </button>
  );
});

SourceCitations.propTypes = {
  sources: PropTypes.arrayOf(PropTypes.object),
  onOpen: PropTypes.func,
  className: PropTypes.string,
};

export default SourceCitations;
