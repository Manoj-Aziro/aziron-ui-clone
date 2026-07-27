import PropTypes from 'prop-types';
import { ChevronDown, ChevronRight, FileText, Folder, Pencil, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { SkillExplorerInlineInput } from './SkillExplorerInlineInput';

export function SkillFileTreeItem({
  dropTargetPath,
  inlineDraft,
  node,
  activePath,
  dirtyPaths,
  expandedPaths,
  forceExpanded,
  onDragEnd,
  onDragOverNode,
  onDragStart,
  onDropNode,
  onExpandedChange,
  onInlineCancel,
  onInlineSubmit,
  onOpenFile,
  onOpenContextMenu,
  onStartRename,
  onDeletePath,
}) {
  const { t } = useTranslation('skills');
  const isFolder = node.type === 'folder';
  const isActive = node.path && node.path === activePath;
  const hasChildren = isFolder && node.children.length > 0;
  const isEditing = inlineDraft?.mode === 'rename' && inlineDraft.target?.path === node.path;
  const isCreatingChild = inlineDraft?.mode === 'create' && inlineDraft.parentPath === node.path;
  const isDropTarget = isFolder && dropTargetPath === node.path;
  const isExpanded = expandedPaths.has(node.path);
  const expanded = isExpanded || isCreatingChild || forceExpanded;

  const inlineLabel =
    inlineDraft?.type === 'folder'
      ? t('explorer.inlineFolderLabel')
      : t('explorer.inlineFileLabel');
  const inlinePlaceholder =
    inlineDraft?.type === 'folder'
      ? t('explorer.inlineFolderPlaceholder')
      : t('explorer.inlineFilePlaceholder');

  const handleDragStart = (event) => {
    if (!node.path) return;

    event.stopPropagation();
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData(
      'application/x-aziron-skill-path',
      JSON.stringify({ path: node.path, type: node.type })
    );
    onDragStart(node);
  };
  const rowDragProps = {
    draggable: Boolean(node.path),
    onDragEnd,
    onDragStart: handleDragStart,
  };

  return (
    <li>
      {isEditing ? (
        <SkillExplorerInlineInput
          depth={Math.max(node.depth - 1, 0)}
          error={inlineDraft.error}
          initialValue={inlineDraft.value}
          label={inlineLabel}
          placeholder={inlinePlaceholder}
          type={inlineDraft.type}
          onCancel={onInlineCancel}
          onSubmit={onInlineSubmit}
        />
      ) : (
        <div
          className={cn(
            'group/tree flex h-9 items-center gap-1 rounded-md pr-1 text-xs transition-colors lg:h-8',
            isActive ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted/70',
            isDropTarget && 'bg-primary/15 text-primary ring-1 ring-primary/30'
          )}
          style={{ paddingLeft: `${Math.max(node.depth - 1, 0) * 14 + 6}px` }}
          {...rowDragProps}
          onContextMenu={(event) => onOpenContextMenu(event, node)}
          onDragOver={(event) => onDragOverNode(event, node)}
          onDrop={(event) => onDropNode(event, node)}
        >
          {isFolder ? (
            <button
              type="button"
              className="flex size-5 shrink-0 items-center justify-center rounded hover:bg-muted"
              onClick={() => onExpandedChange(node.path, !isExpanded)}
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
            {...rowDragProps}
            onClick={() =>
              isFolder ? onExpandedChange(node.path, !isExpanded) : onOpenFile(node.path)
            }
          >
            {node.name}
            {!isFolder && dirtyPaths.has(node.path) && (
              <span className="ml-1 inline-block size-1.5 rounded-full bg-primary" />
            )}
          </button>
          {/* Row actions stay visible on touch layouts — hover reveal is unreachable there. */}
          {node.path && (
            <div className="flex shrink-0 transition-opacity lg:opacity-0 lg:group-hover/tree:opacity-100">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-6"
                aria-label={t('explorer.rename')}
                onClick={() => onStartRename(node)}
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
      )}
      {hasChildren && expanded && (
        <ul className="space-y-0.5">
          {isCreatingChild && (
            <li>
              <SkillExplorerInlineInput
                depth={node.depth}
                error={inlineDraft.error}
                initialValue={inlineDraft.value}
                label={inlineLabel}
                placeholder={inlinePlaceholder}
                type={inlineDraft.type}
                onCancel={onInlineCancel}
                onSubmit={onInlineSubmit}
              />
            </li>
          )}
          {node.children.map((child) => (
            <SkillFileTreeItem
              key={`${child.type}:${child.path}`}
              dropTargetPath={dropTargetPath}
              inlineDraft={inlineDraft}
              node={child}
              activePath={activePath}
              dirtyPaths={dirtyPaths}
              expandedPaths={expandedPaths}
              forceExpanded={forceExpanded}
              onDragEnd={onDragEnd}
              onDragOverNode={onDragOverNode}
              onDragStart={onDragStart}
              onDropNode={onDropNode}
              onExpandedChange={onExpandedChange}
              onInlineCancel={onInlineCancel}
              onInlineSubmit={onInlineSubmit}
              onOpenFile={onOpenFile}
              onOpenContextMenu={onOpenContextMenu}
              onStartRename={onStartRename}
              onDeletePath={onDeletePath}
            />
          ))}
        </ul>
      )}
      {isFolder && !hasChildren && expanded && isCreatingChild && (
        <ul className="space-y-0.5">
          <li>
            <SkillExplorerInlineInput
              depth={node.depth}
              error={inlineDraft.error}
              initialValue={inlineDraft.value}
              label={inlineLabel}
              placeholder={inlinePlaceholder}
              type={inlineDraft.type}
              onCancel={onInlineCancel}
              onSubmit={onInlineSubmit}
            />
          </li>
        </ul>
      )}
    </li>
  );
}

SkillFileTreeItem.propTypes = {
  dropTargetPath: PropTypes.string,
  inlineDraft: PropTypes.shape({
    error: PropTypes.string,
    mode: PropTypes.oneOf(['create', 'rename']).isRequired,
    parentPath: PropTypes.string,
    target: PropTypes.shape({
      path: PropTypes.string,
    }),
    type: PropTypes.oneOf(['file', 'folder']).isRequired,
    value: PropTypes.string,
  }),
  node: PropTypes.shape({
    name: PropTypes.string.isRequired,
    path: PropTypes.string.isRequired,
    type: PropTypes.oneOf(['folder', 'file']).isRequired,
    depth: PropTypes.number.isRequired,
    children: PropTypes.arrayOf(PropTypes.object).isRequired,
  }).isRequired,
  activePath: PropTypes.string,
  dirtyPaths: PropTypes.instanceOf(Set).isRequired,
  expandedPaths: PropTypes.instanceOf(Set).isRequired,
  forceExpanded: PropTypes.bool,
  onDragEnd: PropTypes.func.isRequired,
  onDragOverNode: PropTypes.func.isRequired,
  onDragStart: PropTypes.func.isRequired,
  onDropNode: PropTypes.func.isRequired,
  onExpandedChange: PropTypes.func.isRequired,
  onInlineCancel: PropTypes.func.isRequired,
  onInlineSubmit: PropTypes.func.isRequired,
  onOpenFile: PropTypes.func.isRequired,
  onOpenContextMenu: PropTypes.func.isRequired,
  onStartRename: PropTypes.func.isRequired,
  onDeletePath: PropTypes.func.isRequired,
};
