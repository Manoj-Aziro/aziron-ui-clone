import PropTypes from 'prop-types';
import { useCallback } from 'react';
import {
  ExternalLink,
  File,
  FileSpreadsheet,
  FileText,
  FileType,
  Image as ImageIcon,
  Presentation,
  X,
} from 'lucide-react';

import { cn } from '@/lib/utils';

import { SourceFavicon } from './SourceFavicon';

const FILE_TYPE_ICON = {
  pdf: FileText,
  doc: FileText,
  txt: FileType,
  sheet: FileSpreadsheet,
  ppt: Presentation,
  image: ImageIcon,
  file: File,
};

const openSourceUrl = (url) => {
  if (typeof window !== 'undefined' && url) {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
};

function SourcePanelRow({ source, index }) {
  const isWeb = source.fileType === 'website' || Boolean(source.domain);
  const Icon = FILE_TYPE_ICON[source.fileType] || File;
  const hasUrl = Boolean(source.url);

  const activate = useCallback(() => openSourceUrl(source.url), [source.url]);
  const onKeyDown = useCallback(
    (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        activate();
      }
    },
    [activate]
  );

  const pageLabel =
    source.page !== null && source.page !== undefined && source.page !== ''
      ? `p. ${source.page}`
      : null;
  const label = isWeb ? source.domain || 'Web' : source.fileType?.toUpperCase() || 'FILE';

  return (
    <li>
      <div
        data-testid="sources-panel-row"
        className={cn(
          'flex gap-3 rounded-xl border border-border/60 p-3',
          hasUrl &&
            'cursor-pointer transition-colors hover:border-primary/40 hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring'
        )}
        {...(hasUrl && {
          role: 'button',
          tabIndex: 0,
          onClick: activate,
          onKeyDown,
          'aria-label': `Open source ${index + 1}: ${source.title}`,
        })}
      >
        <span className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold text-muted-foreground">
          {index + 1}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            {isWeb ? (
              <SourceFavicon
                url={source.url}
                domain={source.domain}
                className="h-3.5 w-3.5 flex-shrink-0 rounded-sm"
              />
            ) : (
              <Icon
                className="h-3.5 w-3.5 flex-shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            )}
            <span className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">
              {label}
            </span>
            {pageLabel && (
              <span className="flex-shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                {pageLabel}
              </span>
            )}
            {hasUrl && (
              <ExternalLink
                className="h-3 w-3 flex-shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            )}
          </div>

          <p className="mt-1 line-clamp-2 text-sm font-medium leading-snug text-foreground/90">
            {source.title}
          </p>
          {source.snippet && (
            <p className="mt-1 line-clamp-2 text-xs leading-snug text-muted-foreground">
              {source.snippet}
            </p>
          )}
        </div>
      </div>
    </li>
  );
}

SourcePanelRow.propTypes = {
  source: PropTypes.shape({
    id: PropTypes.string,
    title: PropTypes.string.isRequired,
    fileType: PropTypes.string,
    page: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    url: PropTypes.string,
    domain: PropTypes.string,
    snippet: PropTypes.string,
  }).isRequired,
  index: PropTypes.number.isRequired,
};

/**
 * Presentational ChatGPT-style sources panel: a header (title + count + close)
 * over a scrollable list of source rows. It owns no positioning — the hosting
 * surface drops it into its own docked panel (dashboard right panel, agents left
 * preview panel), so it never overlaps the chat. Renders nothing when empty.
 */
export function SourcesPanelContent({ sources, onClose, title = 'Sources', className }) {
  if (!Array.isArray(sources) || sources.length === 0) {
    return null;
  }

  return (
    <aside
      role="dialog"
      aria-label={title}
      data-testid="sources-panel"
      className={cn('flex h-full min-h-0 flex-col bg-background', className)}
    >
      <header className="flex items-center justify-between border-b border-border/60 px-4 py-3">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold">{title}</h2>
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
            {sources.length}
          </span>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sources"
            className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        <ol className="flex flex-col gap-2">
          {sources.map((source, index) => (
            <SourcePanelRow
              key={source.id || source.dedupeKey || `${source.title}-${index}`}
              source={source}
              index={index}
            />
          ))}
        </ol>
      </div>
    </aside>
  );
}

SourcesPanelContent.propTypes = {
  sources: PropTypes.arrayOf(PropTypes.object),
  onClose: PropTypes.func,
  title: PropTypes.string,
  className: PropTypes.string,
};

export default SourcesPanelContent;
