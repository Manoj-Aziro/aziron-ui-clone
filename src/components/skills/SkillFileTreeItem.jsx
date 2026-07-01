import PropTypes from 'prop-types';
import { ChevronDown, ChevronRight, FileText, Folder, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function SkillFileTreeItem({
  node,
  activePath,
  dirtyPaths,
  onOpenFile,
  onRenamePath,
  onDeletePath,
}) {
  const { t } = useTranslation('skills');
  const [expanded, setExpanded] = useState(true);
  const isFolder = node.type === 'folder';
  const isActive = node.path && node.path === activePath;
  const hasChildren = isFolder && node.children.length > 0;

  return (
    <li>
      <div
        className={cn(
          'group/tree flex h-8 items-center gap-1 rounded-md pr-1 text-xs transition-colors',
          isActive ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted/70'
        )}
        style={{ paddingLeft: `${Math.max(node.depth - 1, 0) * 14 + 6}px` }}
      >
        {isFolder ? (
          <button
            type="button"
            className="flex size-5 shrink-0 items-center justify-center rounded hover:bg-muted"
            onClick={() => setExpanded((current) => !current)}
            aria-label={expanded ? 'Collapse' : 'Expand'}
          >
            {expanded ? (
              <ChevronDown className="size-3.5" />
            ) : (
              <ChevronRight className="size-3.5" />
            )}
          </button>
        ) : (
          <span className="size-5 shrink-0" aria-hidden />
        )}
        {isFolder ? (
          <Folder className="size-3.5 shrink-0" />
        ) : (
          <FileText className="size-3.5 shrink-0" />
        )}
        <button
          type="button"
          className="min-w-0 flex-1 truncate text-left"
          onClick={() => (isFolder ? setExpanded((current) => !current) : onOpenFile(node.path))}
        >
          {node.name}
          {!isFolder && dirtyPaths.has(node.path) && (
            <span className="ml-1 inline-block size-1.5 rounded-full bg-primary" />
          )}
        </button>
        {node.path && (
          <div className="flex shrink-0 opacity-0 transition-opacity group-hover/tree:opacity-100">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-6"
              aria-label={t('explorer.rename')}
              onClick={() => onRenamePath(node)}
            >
              <Pencil className="size-3" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-6 text-destructive hover:text-destructive"
              aria-label={t('explorer.delete')}
              onClick={() => onDeletePath(node)}
            >
              <Trash2 className="size-3" />
            </Button>
          </div>
        )}
      </div>
      {hasChildren && expanded && (
        <ul className="space-y-0.5">
          {node.children.map((child) => (
            <SkillFileTreeItem
              key={`${child.type}:${child.path}`}
              node={child}
              activePath={activePath}
              dirtyPaths={dirtyPaths}
              onOpenFile={onOpenFile}
              onRenamePath={onRenamePath}
              onDeletePath={onDeletePath}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

SkillFileTreeItem.propTypes = {
  node: PropTypes.shape({
    name: PropTypes.string.isRequired,
    path: PropTypes.string.isRequired,
    type: PropTypes.oneOf(['folder', 'file']).isRequired,
    depth: PropTypes.number.isRequired,
    children: PropTypes.arrayOf(PropTypes.object).isRequired,
  }).isRequired,
  activePath: PropTypes.string,
  dirtyPaths: PropTypes.instanceOf(Set).isRequired,
  onOpenFile: PropTypes.func.isRequired,
  onRenamePath: PropTypes.func.isRequired,
  onDeletePath: PropTypes.func.isRequired,
};
