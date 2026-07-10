import PropTypes from 'prop-types';
import { Check, ChevronDown, ChevronRight, Copy, FileText, Folder } from 'lucide-react';
import { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buildSkillFileTree } from '@/components/skills/utils/skillFileTree';
import { getFileName, getLanguageForPath } from '@/components/skills/utils/skillPaths';
import { SkillCodeEditor } from '@/components/skills/SkillCodeEditor';
import { cn } from '@/lib/utils';

// Normalise the dashboard skill-file shape into what buildSkillFileTree expects.
const toTreeFiles = (files) =>
  (Array.isArray(files) ? files : [])
    .map((file) => ({
      path: String(file?.file_path ?? file?.filePath ?? file?.path ?? file?.name ?? ''),
      content: String(file?.content ?? file?.body ?? ''),
    }))
    .filter((file) => file.path);

const collectFolderPaths = (node, acc = new Set()) => {
  if (node?.type === 'folder' && node.path) {
    acc.add(node.path);
  }
  node?.children?.forEach((child) => collectFolderPaths(child, acc));
  return acc;
};

const getBasename = (path) =>
  String(path || '')
    .split('/')
    .pop() ?? '';

// Prefer SKILL.md (the skill's entrypoint) as the initially-open file.
const pickDefaultFile = (files) => {
  const skillMd = files.find((file) => getBasename(file.path) === 'SKILL.md');
  return (skillMd ?? files[0])?.path ?? '';
};

function TreeRow({ node, expanded, activePath, onToggle, onSelect }) {
  const isFolder = node.type === 'folder';
  const isOpen = expanded.has(node.path);
  const isActive = !isFolder && node.path === activePath;

  return (
    <li>
      <button
        type="button"
        onClick={() => (isFolder ? onToggle(node.path) : onSelect(node.path))}
        title={node.name}
        className={cn(
          'flex h-8 w-full items-center gap-1 rounded-md pr-2 text-xs transition-colors',
          isActive ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted/70'
        )}
        style={{ paddingLeft: `${Math.max(node.depth - 1, 0) * 14 + 6}px` }}
      >
        {isFolder ? (
          isOpen ? (
            <ChevronDown className="size-3.5 shrink-0" aria-hidden />
          ) : (
            <ChevronRight className="size-3.5 shrink-0" aria-hidden />
          )
        ) : (
          <span className="size-3.5 shrink-0" aria-hidden />
        )}
        {isFolder ? (
          <Folder className="size-3.5 shrink-0" aria-hidden />
        ) : (
          <FileText className="size-3.5 shrink-0" aria-hidden />
        )}
        <span className="min-w-0 flex-1 truncate text-left">{node.name}</span>
      </button>
      {isFolder && isOpen && node.children.length > 0 && (
        <ul className="space-y-0.5">
          {node.children.map((child) => (
            <TreeRow
              key={`${child.type}:${child.path}`}
              node={child}
              expanded={expanded}
              activePath={activePath}
              onToggle={onToggle}
              onSelect={onSelect}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

TreeRow.propTypes = {
  node: PropTypes.object.isRequired,
  expanded: PropTypes.instanceOf(Set).isRequired,
  activePath: PropTypes.string,
  onToggle: PropTypes.func.isRequired,
  onSelect: PropTypes.func.isRequired,
};

/**
 * Read-only preview of a skill's files — a file tree (as on the skills page) beside
 * the selected file's contents. Designed to fill its container.
 */
export function SkillFilesPreview({ files, rootName }) {
  const treeFiles = useMemo(() => toTreeFiles(files), [files]);
  const tree = useMemo(
    () => buildSkillFileTree({ files: treeFiles, rootName: rootName || 'skill' }),
    [treeFiles, rootName]
  );

  const [expanded, setExpanded] = useState(() => collectFolderPaths(tree));
  const [selectedPath, setSelectedPath] = useState('');
  const [copied, setCopied] = useState(false);
  // false = "Edit" (read-only source), true = rendered markdown.
  const [rendered, setRendered] = useState(false);

  // Always resolve to a file that exists — fall back to the default when the
  // selection is empty or no longer valid (e.g. after the file set changes) so a
  // proper file is shown instead of an empty "select a file" state.
  const activePath =
    selectedPath && treeFiles.some((file) => file.path === selectedPath)
      ? selectedPath
      : pickDefaultFile(treeFiles);
  const activeFile = treeFiles.find((file) => file.path === activePath) ?? null;
  const language = activePath ? getLanguageForPath(activePath) : 'text';
  const isMarkdown = language === 'markdown';

  const toggleFolder = (path) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });

  const handleCopy = () => {
    const text = activeFile?.content ?? '';
    if (!text || !navigator?.clipboard?.writeText) return;
    navigator.clipboard.writeText(text).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      },
      () => {}
    );
  };

  if (treeFiles.length === 0) {
    return (
      <div className="flex h-full items-center justify-center rounded-lg border border-border text-sm text-muted-foreground">
        This skill has no files.
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border border-border sm:flex-row">
      <div className="flex max-h-40 w-full shrink-0 flex-col overflow-y-auto border-b border-border bg-muted/20 p-2 sm:max-h-none sm:w-[220px] sm:border-b-0 sm:border-r">
        <div className="mb-1 truncate px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {tree.name}
        </div>
        <ul className="space-y-0.5">
          {tree.children.map((node) => (
            <TreeRow
              key={`${node.type}:${node.path}`}
              node={node}
              expanded={expanded}
              activePath={activePath}
              onToggle={toggleFolder}
              onSelect={setSelectedPath}
            />
          ))}
        </ul>
      </div>

      <div className="flex min-h-[12rem] min-w-0 flex-1 flex-col sm:min-h-0">
        <div className="flex min-h-11 shrink-0 items-center justify-between gap-3 border-b border-border bg-muted/30 px-3">
          <span className="flex min-w-0 items-center gap-2">
            <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="min-w-0 truncate text-sm font-medium text-foreground">
              {activePath ? getFileName(activePath) : 'Select a file'}
            </span>
            {activePath && (
              <Badge variant="outline" className="font-mono uppercase">
                {language}
              </Badge>
            )}
          </span>
          <span className="flex shrink-0 items-center gap-2">
            {activeFile?.content ? (
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border/60 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                {copied ? (
                  <Check className="size-3" aria-hidden />
                ) : (
                  <Copy className="size-3" aria-hidden />
                )}
                {copied ? 'Copied' : 'Copy'}
              </button>
            ) : null}
            {isMarkdown && (
              <div className="flex shrink-0 rounded-md border border-border p-0.5">
                <Button
                  type="button"
                  size="sm"
                  variant={!rendered ? 'secondary' : 'ghost'}
                  onClick={() => setRendered(false)}
                  className="h-7 px-2 text-xs"
                >
                  Edit
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={rendered ? 'secondary' : 'ghost'}
                  onClick={() => setRendered(true)}
                  className="h-7 px-2 text-xs"
                >
                  Preview
                </Button>
              </div>
            )}
          </span>
        </div>
        <div className="min-h-0 flex-1 overflow-hidden">
          {!activeFile ? (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
              Select a file to view its contents.
            </div>
          ) : isMarkdown && rendered ? (
            <div className="h-full overflow-auto bg-background px-6 py-4">
              <div className="prose prose-sm max-w-none dark:prose-invert">
                <ReactMarkdown>{activeFile.content}</ReactMarkdown>
              </div>
            </div>
          ) : (
            <SkillCodeEditor
              key={activePath}
              value={activeFile.content}
              language={language}
              readOnly
            />
          )}
        </div>
      </div>
    </div>
  );
}

SkillFilesPreview.propTypes = {
  files: PropTypes.array,
  rootName: PropTypes.string,
};

export default SkillFilesPreview;
