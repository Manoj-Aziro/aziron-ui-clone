import { useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { ChevronDown, ChevronRight, Replace, Check, Database, FolderUp, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { FileTypeThumbnail } from '@/components/agent/FileTypeThumbnail';

function SourceKindIcon({ kind, className }) {
  const Icon = kind === 'vectordb' ? Database : FolderUp;
  return (
    <Icon size={14} className={cn('flex-shrink-0 text-muted-foreground', className)} aria-hidden />
  );
}

function FileRow({ file, selected, onToggle }) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      title={file.name}
      onClick={() => onToggle(file)}
      className={cn(
        'flex h-7 w-full min-h-7 items-center gap-2 rounded-md px-2 text-left transition-colors',
        selected ? 'bg-primary/10 ring-1 ring-inset ring-primary/25' : 'hover:bg-accent'
      )}
    >
      <FileTypeThumbnail file={file} />
      <span className="min-w-0 flex-1 truncate text-xs font-medium leading-4 text-foreground">
        {file.name}
      </span>
      {selected && (
        <Check size={14} className="flex-shrink-0 text-primary" strokeWidth={2.5} aria-hidden />
      )}
    </button>
  );
}

function SourceRow({ source, active, onSelect }) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      title={source.label}
      onClick={() => onSelect(source.id)}
      className={cn(
        'flex h-7 w-full min-h-7 items-center gap-2 rounded-md px-2 text-left transition-colors',
        active ? 'bg-primary/10 ring-1 ring-inset ring-primary/25' : 'hover:bg-accent'
      )}
    >
      <SourceKindIcon kind={source.kind} />
      <span className="min-w-0 flex-1 truncate text-xs font-medium leading-4 text-foreground">
        {source.label}
      </span>
      <span className="flex-shrink-0 text-xs text-muted-foreground">{source.files.length}</span>
    </button>
  );
}

/**
 * Context card shown in the chat composer. Lists one source's files at a time.
 * The switch icon (top-right) flips the body to the list of sources; selecting
 * one returns to its file list. Design ported from the UX repo's
 * KudosDriveFileList (source switcher added).
 */
export function AgentContextCard({
  sources = [],
  activeSourceId,
  selectedFileIds = [],
  onSourceChange,
  onToggleFile,
  loading = false,
  className,
}) {
  const [expanded, setExpanded] = useState(true);
  const [showSourceList, setShowSourceList] = useState(false);

  const activeSource = useMemo(
    () => sources.find((s) => s.id === activeSourceId) ?? sources[0] ?? null,
    [sources, activeSourceId]
  );

  if (!loading && sources.length === 0) return null;

  const files = activeSource?.files ?? [];
  const canSwitch = sources.length > 1;

  const handleSelectSource = (id) => {
    onSourceChange?.(id);
    setShowSourceList(false);
  };

  return (
    <div className={cn('bg-background border-b border-border', className)}>
      {/* Header */}
      <div className="flex h-8 items-center gap-2 px-3 py-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
          aria-expanded={expanded}
        >
          {expanded ? (
            <ChevronDown size={14} className="flex-shrink-0 text-foreground/70" aria-hidden />
          ) : (
            <ChevronRight size={14} className="flex-shrink-0 text-foreground/70" aria-hidden />
          )}
          <span className="min-w-0 truncate text-xs leading-4 text-muted-foreground">
            {loading ? (
              'Loading context…'
            ) : showSourceList ? (
              'Select a context source'
            ) : (
              <>
                {files.length} file{files.length === 1 ? '' : 's'} in{' '}
                <span className="font-semibold text-foreground">{activeSource?.label}</span>
              </>
            )}
          </span>
        </button>

        {canSwitch && (
          <button
            type="button"
            onClick={() => setShowSourceList((v) => !v)}
            title="Switch context source"
            aria-label="Switch context source"
            aria-pressed={showSourceList}
            className={cn(
              'flex size-7 flex-shrink-0 items-center justify-center rounded-[6px] border border-border transition-colors',
              showSourceList
                ? 'bg-accent text-foreground'
                : 'bg-card text-foreground/60 hover:bg-accent hover:text-foreground'
            )}
          >
            <Replace size={14} aria-hidden />
          </button>
        )}
      </div>

      {/* Body */}
      {expanded && (
        <div
          className="flex max-h-[132px] flex-col gap-0.5 overflow-y-auto overscroll-y-contain px-2 pb-2"
          role="listbox"
          aria-label={showSourceList ? 'Context sources' : `Files in ${activeSource?.label ?? ''}`}
        >
          {loading && sources.length === 0 && (
            <p className="px-2 py-2 text-xs text-muted-foreground">Loading context…</p>
          )}

          {showSourceList
            ? sources.map((source) => (
                <SourceRow
                  key={source.id}
                  source={source}
                  active={source.id === activeSource?.id}
                  onSelect={handleSelectSource}
                />
              ))
            : files.map((file) => (
                <FileRow
                  key={file.id}
                  file={file}
                  selected={selectedFileIds.includes(file.id)}
                  onToggle={onToggleFile}
                />
              ))}
        </div>
      )}
    </div>
  );
}

/**
 * Strip of selected context files rendered above the composer (separate from
 * the uploaded-file thumbnails). Each chip is removable. Ported from the UX
 * repo's KudosDriveContextStrip.
 */
export function ContextChipStrip({ files = [], onRemove, className }) {
  if (!files.length) return null;

  return (
    <div className={cn('border-b border-border bg-background px-2 py-1.5', className)}>
      <div
        role="list"
        aria-label="Context files attached to your message"
        className="flex flex-wrap gap-1.5"
      >
        {files.map((file) => (
          <span
            key={file.id}
            role="listitem"
            title={file.name}
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-card py-0.5 pl-1.5 pr-0.5"
          >
            <FileTypeThumbnail file={file} />
            <span className="max-w-[120px] truncate text-xs font-medium text-foreground">
              {file.name}
            </span>
            {onRemove && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={(e) => {
                  e.stopPropagation();
                  onRemove(file.id);
                }}
                aria-label={`Remove ${file.name} from context`}
                title="Remove from context"
                className="h-4 w-4 shrink-0 text-foreground/70"
              >
                <X className="h-2.5 w-2.5" />
              </Button>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}

ContextChipStrip.propTypes = {
  files: PropTypes.array,
  onRemove: PropTypes.func,
  className: PropTypes.string,
};

AgentContextCard.propTypes = {
  sources: PropTypes.array,
  activeSourceId: PropTypes.string,
  selectedFileIds: PropTypes.arrayOf(PropTypes.string),
  onSourceChange: PropTypes.func,
  onToggleFile: PropTypes.func,
  loading: PropTypes.bool,
  className: PropTypes.string,
};

export default AgentContextCard;
