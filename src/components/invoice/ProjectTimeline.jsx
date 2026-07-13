import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import {
  ChevronDown,
  ChevronRight,
  Filter,
  FileText,
  Pencil,
  Sparkles,
  UserRound,
  FilePlus,
  Database,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Card, CardContent } from '@/components/ui/card';
import { DOCUMENT_TYPES } from '@/constants/documentTypeSchemas';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

const TIMELINE_CHANGE_TYPES = [
  { id: 'all', label: 'All changes' },
  { id: 'created', label: 'Project created' },
  { id: 'created_manual', label: 'Project created (manual)' },
  { id: 'field_updated', label: 'Field updates' },
  { id: 'document_uploaded', label: 'Document uploads' },
  { id: 'delta_applied', label: 'AI updates applied' },
];

const timelineChangePropType = PropTypes.shape({
  field: PropTypes.string,
  label: PropTypes.string,
  previousValue: PropTypes.node,
  newValue: PropTypes.node,
});

const documentRefPropType = PropTypes.shape({
  type: PropTypes.string,
  fileName: PropTypes.string,
});

const timelineEntryPropType = PropTypes.shape({
  id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  projectId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  summary: PropTypes.string,
  timestamp: PropTypes.string,
  userName: PropTypes.string,
  version: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  changeType: PropTypes.string,
  documentRef: documentRefPropType,
  changes: PropTypes.arrayOf(timelineChangePropType),
});

function formatTimelineDate(iso) {
  try {
    return new Date(iso).toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function timelineEntryIconBg(changeType) {
  const map = {
    created_manual: 'bg-muted-foreground',
    created: 'bg-success',
    delta_applied: 'bg-primary',
    document_uploaded: 'bg-secondary',
    field_updated: 'bg-foreground/80',
  };
  return map[changeType] ?? 'bg-primary';
}

function timelineChangeBadgeClass(changeType) {
  const map = {
    created_manual: 'border-border bg-muted/50 text-muted-foreground',
    created: 'border-success/40 bg-success/10 text-success-foreground',
    delta_applied: 'border-primary/40 bg-primary/10 text-primary',
    document_uploaded: 'border-border bg-secondary/50 text-secondary-foreground',
    field_updated: 'border-border bg-muted text-foreground',
  };
  return map[changeType] ?? 'border-border bg-muted/50 text-muted-foreground';
}

function timelineEntryIconWrapperClass(changeType) {
  return cn(
    'absolute left-0 top-1.5 flex size-6 items-center justify-center rounded-full text-primary-foreground ring-4 ring-background [&_svg]:pointer-events-none',
    timelineEntryIconBg(changeType)
  );
}

function EntryIcon({ changeType }) {
  const wrapperClass = timelineEntryIconWrapperClass(changeType);
  const iconClass = 'size-3 shrink-0';

  let Icon = FileText;
  if (changeType === 'created_manual') {
    Icon = UserRound;
  } else if (changeType === 'document_uploaded') {
    Icon = FilePlus;
  } else if (changeType === 'field_updated') {
    Icon = Pencil;
  } else if (changeType === 'created' || changeType === 'delta_applied') {
    Icon = Sparkles;
  }

  return (
    <span className={wrapperClass}>
      <Icon className={iconClass} aria-hidden />
    </span>
  );
}

EntryIcon.propTypes = {
  changeType: PropTypes.string,
};

function changeTypeLabel(changeType) {
  const map = {
    created: 'AI created',
    created_manual: 'Manual create',
    delta_applied: 'AI updates applied',
    document_uploaded: 'Doc uploaded',
    field_updated: 'Fields updated',
  };
  return map[changeType] ?? changeType?.replaceAll('_', ' ') ?? '';
}

function TimelineEntryHeader({ entry }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-foreground">{entry.summary}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {formatTimelineDate(entry.timestamp)} · {entry.userName}
          {entry.version ? ` · v${entry.version}` : ''}
        </p>
      </div>
      <Badge
        variant="outline"
        className={cn('shrink-0 text-xs', timelineChangeBadgeClass(entry.changeType))}
      >
        {changeTypeLabel(entry.changeType)}
      </Badge>
    </div>
  );
}

TimelineEntryHeader.propTypes = {
  entry: timelineEntryPropType,
};

function TimelineDocumentRef({ documentRef }) {
  if (!documentRef) {
    return null;
  }

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <FileText className="size-3.5 shrink-0" aria-hidden />
        <span className="font-medium text-foreground">{documentRef.type}</span>
        <span className="truncate">— {documentRef.fileName}</span>
      </p>
    </div>
  );
}

TimelineDocumentRef.propTypes = {
  documentRef: documentRefPropType,
};

function TimelineDeltaPreview({ changes }) {
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {changes.slice(0, 4).map((change) => (
        <Badge key={change.field} variant="outline" className="text-[11px] font-normal">
          {change.label}: {change.previousValue} → {change.newValue}
        </Badge>
      ))}
      {changes.length > 4 ? (
        <span className="text-[11px] text-muted-foreground">+{changes.length - 4} more</span>
      ) : null}
    </div>
  );
}

TimelineDeltaPreview.propTypes = {
  changes: PropTypes.arrayOf(timelineChangePropType),
};

function TimelineEntryActions({ changes, expanded, isDelta, onToggleExpanded }) {
  if (!changes?.length) {
    return null;
  }

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-7 gap-1 px-2 text-xs"
        onClick={onToggleExpanded}
      >
        {expanded ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
        {isDelta ? 'View accepted changes' : 'View changes'} ({changes.length})
      </Button>
      <Button type="button" variant="ghost" size="sm" className="h-7 gap-1 px-2 text-xs">
        <Database className="size-3.5" />
        View project details
      </Button>
    </div>
  );
}

TimelineEntryActions.propTypes = {
  changes: PropTypes.arrayOf(timelineChangePropType),
  expanded: PropTypes.bool,
  isDelta: PropTypes.bool,
  onToggleExpanded: PropTypes.func,
};

function TimelineChangesTable({ changes }) {
  return (
    <div className="mt-2 overflow-hidden rounded-lg border border-border">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="h-8 text-xs">Field</TableHead>
            <TableHead className="h-8 text-xs">Previous</TableHead>
            <TableHead className="h-8 text-xs">Updated</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {changes.map((change) => (
            <TableRow key={change.field}>
              <TableCell className="py-2 text-xs font-medium">{change.label}</TableCell>
              <TableCell className="py-2 text-xs text-muted-foreground">
                {change.previousValue}
              </TableCell>
              <TableCell className="py-2 text-xs">{change.newValue}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

TimelineChangesTable.propTypes = {
  changes: PropTypes.arrayOf(timelineChangePropType),
};

function TimelineEntry({ entry, highlighted }) {
  const [expanded, setExpanded] = useState(
    highlighted || (entry.changes?.length > 0 && entry.changes.length <= 6)
  );
  const rowRef = useRef(null);
  const hasChanges = entry.changes?.length > 0;
  const isDelta = entry.changeType === 'delta_applied';

  useEffect(() => {
    if (highlighted && rowRef.current) {
      rowRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [highlighted]);

  return (
    <li
      ref={rowRef}
      className={cn(
        'relative flex gap-4 pb-8 last:pb-0',
        highlighted && 'rounded-lg ring-2 ring-primary/30 ring-offset-2 ring-offset-background'
      )}
    >
      <EntryIcon changeType={entry.changeType} />
      <div className="ml-8 min-w-0 flex-1">
        <TimelineEntryHeader entry={entry} />
        <TimelineDocumentRef documentRef={entry.documentRef} />

        {isDelta && hasChanges && !expanded ? (
          <TimelineDeltaPreview changes={entry.changes} />
        ) : null}

        <TimelineEntryActions
          changes={entry.changes}
          expanded={expanded}
          isDelta={isDelta}
          onToggleExpanded={() => setExpanded((value) => !value)}
        />

        {hasChanges && expanded ? <TimelineChangesTable changes={entry.changes} /> : null}
      </div>
    </li>
  );
}

TimelineEntry.propTypes = {
  entry: timelineEntryPropType,
  highlighted: PropTypes.bool,
};

export function ProjectTimeline({ projectId, entries }) {
  const [userFilter, setUserFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [docType, setDocType] = useState('all');
  const [changeType, setChangeType] = useState('all');

  const users = useMemo(
    () =>
      [...new Set(entries.map((e) => e.userName))].sort((firstUser, secondUser) => {
        if (firstUser === undefined && secondUser === undefined) return 0;
        if (firstUser === undefined) return 1;
        if (secondUser === undefined) return -1;
        const first = String(firstUser);
        const second = String(secondUser);
        if (first === second) return 0;
        return first > second ? 1 : -1;
      }),
    [entries]
  );

  const filtered = useMemo(() => {
    return entries.filter((e) => {
      if (e.projectId !== projectId) return false;
      if (userFilter && e.userName !== userFilter) return false;
      if (changeType !== 'all' && e.changeType !== changeType) return false;
      if (docType !== 'all' && e.documentRef?.type !== docType) return false;
      return true;
    });
  }, [entries, projectId, userFilter, changeType, docType]);

  const handleClearFilters = useCallback(() => {
    setUserFilter('');
    setDateFrom('');
    setDocType('all');
    setChangeType('all');
  }, []);

  const hasActiveFilters = userFilter || dateFrom || docType !== 'all' || changeType !== 'all';

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-xl border border-border bg-muted/20 px-4 py-3">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:gap-4">
          <div className="flex shrink-0 items-center gap-2 text-sm font-medium text-muted-foreground">
            <Filter className="size-4 shrink-0" aria-hidden />
            Filters
          </div>
          <div className="flex min-w-0 flex-1 flex-row flex-wrap items-center gap-x-4 gap-y-3">
            <div className="flex w-auto shrink-0 items-center gap-2">
              <label
                htmlFor="timeline-user-filter"
                className="shrink-0 text-xs text-muted-foreground"
              >
                User
              </label>
              <Select
                value={userFilter || 'all'}
                onValueChange={(v) => setUserFilter(v === 'all' ? '' : v)}
              >
                <SelectTrigger id="timeline-user-filter" className="w-[min(11rem,28vw)]">
                  <SelectValue placeholder="All users" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="all">All users</SelectItem>
                    {users.map((u) => (
                      <SelectItem key={u} value={u}>
                        {u}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div className="flex w-auto shrink-0 items-center gap-2">
              <label
                htmlFor="timeline-document-filter"
                className="shrink-0 text-xs text-muted-foreground"
              >
                Document
              </label>
              <Select value={docType} onValueChange={setDocType}>
                <SelectTrigger id="timeline-document-filter" className="w-[min(11rem,28vw)]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="all">All types</SelectItem>
                    {DOCUMENT_TYPES.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.displayLabel ?? t.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div className="flex w-auto shrink-0 items-center gap-2">
              <label
                htmlFor="timeline-change-filter"
                className="shrink-0 text-xs text-muted-foreground"
              >
                Change
              </label>
              <Select value={changeType} onValueChange={setChangeType}>
                <SelectTrigger id="timeline-change-filter" className="w-[min(12rem,30vw)]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {TIMELINE_CHANGE_TYPES.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            {hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 shrink-0 px-2 text-xs"
                onClick={handleClearFilters}
              >
                Clear filters
              </Button>
            )}
          </div>
        </div>
      </div>

      <Card>
        <CardContent className="p-6">
          {filtered.length === 0 ? (
            <p className="text-sm text-muted-foreground">No timeline entries match your filters.</p>
          ) : (
            <ol className="relative border-l border-border pl-0">
              {filtered.map((entry) => (
                <TimelineEntry key={entry.id} entry={entry} highlighted={false} />
              ))}
            </ol>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

ProjectTimeline.propTypes = {
  projectId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  entries: PropTypes.arrayOf(timelineEntryPropType),
};
