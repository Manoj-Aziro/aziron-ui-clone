import PropTypes from 'prop-types';
import { FilePlus2, FolderPlus, Search, UploadCloud, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { buildSkillFileTree } from '@/components/skills/utils/skillFileTree';
import {
  getFileName,
  getParentPath,
  joinTreePath,
  normalizeTreePath,
} from '@/components/skills/utils/skillPaths';
import { validateDeletePath, validateTreePath } from '@/components/skills/utils/skillValidation';
import { cn } from '@/lib/utils';
import { SkillDeleteDialog } from './SkillDeleteDialog';
import { SkillExplorerContextMenu } from './SkillExplorerContextMenu';
import { SkillExplorerInlineInput } from './SkillExplorerInlineInput';
import { SkillFileTreeItem } from './SkillFileTreeItem';

const filterTree = (node, search) => {
  if (!search) return node;

  const normalizedSearch = search.toLowerCase();
  const children = node.children.map((child) => filterTree(child, search)).filter(Boolean);
  const matches = node.name.toLowerCase().includes(normalizedSearch);

  if (matches || children.length > 0) {
    return { ...node, children };
  }

  return null;
};

const isExternalFileDrag = (event) => Array.from(event.dataTransfer?.types || []).includes('Files');

const readDroppedFileText = (file) => {
  if (typeof file?.text === 'function') {
    return file.text();
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
};

const readFileEntry = (entry) =>
  new Promise((resolve, reject) => {
    entry.file(resolve, reject);
  });

const readDirectoryEntries = (reader) =>
  new Promise((resolve, reject) => {
    reader.readEntries(resolve, reject);
  });

const readAllDirectoryEntries = async (entry) => {
  const reader = entry.createReader();
  const entries = [];

  while (true) {
    const batch = await readDirectoryEntries(reader);
    if (!batch.length) break;
    entries.push(...batch);
  }

  return entries;
};

const collectEntryDropItems = async (entry, parentPath = '') => {
  if (!entry) return { files: [], folders: [] };

  if (entry.isFile) {
    const file = await readFileEntry(entry);
    return {
      files: [{ file, path: joinTreePath(parentPath, file.name || entry.name) }],
      folders: [],
    };
  }

  if (!entry.isDirectory) {
    return { files: [], folders: [] };
  }

  const folderPath = joinTreePath(parentPath, entry.name);
  const children = await readAllDirectoryEntries(entry);
  const nestedItems = await Promise.all(
    children.map((child) => collectEntryDropItems(child, folderPath))
  );

  return nestedItems.reduce(
    (acc, item) => ({
      files: [...acc.files, ...item.files],
      folders: [...acc.folders, ...item.folders],
    }),
    { files: [], folders: [folderPath] }
  );
};

const collectDroppedItems = async (dataTransfer) => {
  const items = Array.from(dataTransfer?.items || []);
  const entries = items
    .map((item) => (typeof item.webkitGetAsEntry === 'function' ? item.webkitGetAsEntry() : null))
    .filter(Boolean);

  if (entries.length) {
    const collected = await Promise.all(entries.map((entry) => collectEntryDropItems(entry)));
    return collected.reduce(
      (acc, item) => ({
        files: [...acc.files, ...item.files],
        folders: [...acc.folders, ...item.folders],
      }),
      { files: [], folders: [] }
    );
  }

  const droppedFiles = items
    .map((item) => (typeof item.getAsFile === 'function' ? item.getAsFile() : null))
    .filter(Boolean);
  const files = droppedFiles.length ? droppedFiles : Array.from(dataTransfer?.files || []);

  return {
    files: files.map((file) => ({
      file,
      path: normalizeTreePath(file.webkitRelativePath || file.name),
    })),
    folders: [],
  };
};

export function SkillFileExplorer({ className, rootName, filesState, onOpenFile }) {
  const { t } = useTranslation('skills');
  const openFile = onOpenFile || filesState.openFile;
  const [inlineDraft, setInlineDraft] = useState(null);
  const [contextMenu, setContextMenu] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [draggedNode, setDraggedNode] = useState(null);
  const [dropTargetPath, setDropTargetPath] = useState(null);
  const [expandedPaths, setExpandedPaths] = useState(() => new Set());
  const [externalDragActive, setExternalDragActive] = useState(false);
  const [externalImporting, setExternalImporting] = useState(false);

  const tree = useMemo(
    () =>
      filterTree(
        buildSkillFileTree({
          files: filesState.files,
          folders: filesState.folders,
          rootName: rootName || t('explorer.root'),
        }),
        filesState.treeSearch
      ),
    [filesState.files, filesState.folders, filesState.treeSearch, rootName, t]
  );

  const rootNode = useMemo(
    () => ({
      name: rootName || t('explorer.root'),
      path: '',
      type: 'folder',
      depth: 0,
      children: tree?.children || [],
    }),
    [rootName, t, tree?.children]
  );

  const closeContextMenu = () => setContextMenu(null);

  const openContextMenu = (event, node) => {
    event.preventDefault();
    event.stopPropagation();
    setContextMenu({
      node,
      x: event.clientX,
      y: event.clientY,
    });
  };

  const getCreateParentPath = (node) =>
    node?.type === 'folder' ? normalizeTreePath(node.path) : getParentPath(node?.path);

  const getDropTargetFolder = (node) =>
    node?.type === 'folder' ? normalizeTreePath(node.path) : getParentPath(node?.path);

  const getInlineLabel = (type) =>
    type === 'folder' ? t('explorer.inlineFolderLabel') : t('explorer.inlineFileLabel');

  const getInlinePlaceholder = (type) =>
    type === 'folder' ? t('explorer.inlineFolderPlaceholder') : t('explorer.inlineFilePlaceholder');

  const setPathExpanded = (path, expanded) => {
    const normalized = normalizeTreePath(path);
    if (!normalized) return;

    setExpandedPaths((current) => {
      const next = new Set(current);
      if (expanded) {
        next.add(normalized);
      } else {
        next.delete(normalized);
      }
      return next;
    });
  };

  const startInlineCreate = ({ type, parentPath = '' }) => {
    const normalizedParentPath = normalizeTreePath(parentPath);
    filesState.setTreeSearch('');
    setPathExpanded(normalizedParentPath, true);
    setInlineDraft({
      mode: 'create',
      type,
      parentPath: normalizedParentPath,
      value: '',
      error: '',
    });
    closeContextMenu();
  };

  const startInlineRename = (target) => {
    setInlineDraft({
      mode: 'rename',
      target,
      type: target.type,
      parentPath: getParentPath(target.path),
      value: target.name || getFileName(target.path),
      error: '',
    });
    closeContextMenu();
  };

  const clearInlineDraft = () => setInlineDraft(null);

  const updateInlineError = (validationKey) => {
    setInlineDraft((current) =>
      current ? { ...current, error: t(validationKey || 'validation.pathExists') } : current
    );
  };

  const handleInlineSubmit = (value) => {
    if (!inlineDraft) return;

    const relativePath = normalizeTreePath(value);
    const nextPath = joinTreePath(inlineDraft.parentPath, relativePath);

    if (inlineDraft.mode === 'rename' && nextPath === inlineDraft.target?.path) {
      clearInlineDraft();
      return;
    }

    if (
      inlineDraft.mode === 'rename' &&
      inlineDraft.target?.type === 'folder' &&
      nextPath.startsWith(`${inlineDraft.target.path}/`)
    ) {
      updateInlineError('validation.cannotMoveFolderIntoSelf');
      return;
    }

    const validationKey = validateTreePath({
      path: nextPath,
      files: filesState.files,
      folders: filesState.folders,
      currentPath: inlineDraft.target?.path,
    });

    if (validationKey) {
      updateInlineError(validationKey);
      return;
    }

    let didUpdate = false;

    if (inlineDraft.mode === 'create' && inlineDraft.type === 'file') {
      didUpdate = filesState.addFile(nextPath);
    } else if (inlineDraft.mode === 'create' && inlineDraft.type === 'folder') {
      didUpdate = filesState.addFolder(nextPath);
    } else if (inlineDraft.mode === 'rename') {
      didUpdate = filesState.renamePath({
        path: inlineDraft.target.path,
        nextPath,
        type: inlineDraft.target.type,
      });
    }

    if (!didUpdate) {
      updateInlineError('validation.pathExists');
      return;
    }

    clearInlineDraft();
  };

  const handleDeleteRequest = (node) => {
    const validationKey = validateDeletePath(node.path);

    if (validationKey) {
      toast.error(t(validationKey));
      return;
    }

    setDeleteTarget(node);
  };

  const handleDeleteConfirm = () => {
    if (deleteTarget) {
      filesState.deletePath({ path: deleteTarget.path, type: deleteTarget.type });
    }
    setDeleteTarget(null);
  };

  const getMoveValidationKey = (source, targetFolder) => {
    const destination = normalizeTreePath(targetFolder);

    if (!source?.path) return 'validation.pathRequired';
    if (getParentPath(source.path) === destination) return 'validation.sameFolder';
    if (
      source.type === 'folder' &&
      (destination === source.path || destination.startsWith(`${source.path}/`))
    ) {
      return 'validation.cannotMoveFolderIntoSelf';
    }

    return validateTreePath({
      path: joinTreePath(destination, getFileName(source.path)),
      files: filesState.files,
      folders: filesState.folders,
      currentPath: source.path,
    });
  };

  const getDraggedNode = (event) => {
    if (draggedNode) return draggedNode;

    try {
      const serialized = event.dataTransfer?.getData('application/x-aziron-skill-path');
      return serialized ? JSON.parse(serialized) : null;
    } catch {
      return null;
    }
  };

  const handleDragOverNode = (event, node) => {
    if (isExternalFileDrag(event)) {
      const targetFolder = getDropTargetFolder(node);

      event.preventDefault();
      if (node.path) {
        event.stopPropagation();
      }
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = 'copy';
      }
      setExternalDragActive(true);
      setDropTargetPath(targetFolder);
      return;
    }

    const source = getDraggedNode(event);
    if (!source) return;

    const targetFolder = getDropTargetFolder(node);
    const validationKey = getMoveValidationKey(source, targetFolder);

    if (node.path) {
      event.stopPropagation();
    }

    if (!validationKey) {
      event.preventDefault();
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = 'move';
      }
      setDropTargetPath(normalizeTreePath(targetFolder));
    }
  };

  const handleExternalDropNode = async (event, node) => {
    event.preventDefault();
    if (node.path) {
      event.stopPropagation();
    }

    const dataTransfer = event.dataTransfer;
    const targetFolder = getDropTargetFolder(node);
    setExternalDragActive(false);
    setDropTargetPath(null);
    setExternalImporting(true);

    try {
      const dropped = await collectDroppedItems(dataTransfer);
      let addedFiles = 0;
      let skipped = 0;

      dropped.folders
        .map((folder) => joinTreePath(targetFolder, folder))
        .filter(Boolean)
        .sort((left, right) => left.length - right.length)
        .forEach((folder) => {
          if (!filesState.addFolder(folder)) {
            skipped += 1;
          }
        });

      for (const item of dropped.files) {
        const path = joinTreePath(targetFolder, item.path);
        if (!path) {
          skipped += 1;
          continue;
        }

        const content = await readDroppedFileText(item.file);
        if (filesState.addFile(path, content)) {
          addedFiles += 1;
        } else {
          skipped += 1;
        }
      }

      if (addedFiles > 0) {
        toast.success(t('explorer.dropAdded', { count: addedFiles }));
      } else if (skipped > 0) {
        toast.error(t('explorer.dropSkipped'));
      }
    } catch {
      toast.error(t('explorer.dropFailed'));
    } finally {
      setExternalImporting(false);
    }
  };

  const handleDropNode = (event, node) => {
    if (isExternalFileDrag(event)) {
      void handleExternalDropNode(event, node);
      return;
    }

    event.preventDefault();
    const source = getDraggedNode(event);
    const targetFolder = getDropTargetFolder(node);
    const validationKey = getMoveValidationKey(source, targetFolder);

    if (node.path) {
      event.stopPropagation();
    }

    setDropTargetPath(null);
    setDraggedNode(null);

    if (validationKey === 'validation.sameFolder') return;

    if (validationKey) {
      toast.error(t(validationKey));
      return;
    }

    const moved = filesState.movePath({
      path: source.path,
      targetFolder,
      type: source.type,
    });

    if (!moved) {
      toast.error(t('validation.pathExists'));
    }
  };

  const rootInlineDraft =
    inlineDraft?.mode === 'create' && normalizeTreePath(inlineDraft.parentPath) === '';
  const rootInlineLabel = getInlineLabel(inlineDraft?.type);
  const rootInlinePlaceholder = getInlinePlaceholder(inlineDraft?.type);
  const showExternalDropAffordance = externalDragActive || externalImporting;

  return (
    <aside
      className={cn(
        'relative flex h-full min-h-0 w-full shrink-0 flex-col overflow-hidden border-r border-border bg-card lg:w-[280px]',
        showExternalDropAffordance && 'ring-2 ring-inset ring-primary/45',
        className
      )}
    >
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border px-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <h2 className="shrink-0 text-sm font-semibold text-foreground">{t('explorer.title')}</h2>
          {showExternalDropAffordance && (
            <span
              className="inline-flex min-w-0 items-center gap-1 rounded-sm border border-primary/25 bg-primary/10 px-2 py-1 text-[11px] font-medium text-primary"
              aria-live="polite"
            >
              <UploadCloud className="size-3.5 shrink-0" />
              <span className="truncate">
                {externalImporting ? t('explorer.dropBusy') : t('explorer.dropHint')}
              </span>
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label={t('explorer.newFile')}
            onClick={() => startInlineCreate({ type: 'file' })}
          >
            <FilePlus2 className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label={t('explorer.newFolder')}
            onClick={() => startInlineCreate({ type: 'folder' })}
          >
            <FolderPlus className="size-4" />
          </Button>
        </div>
      </div>

      <div className="relative shrink-0 border-b border-border p-3">
        <Search
          className="pointer-events-none absolute left-5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          value={filesState.treeSearch}
          onChange={(event) => filesState.setTreeSearch(event.target.value)}
          placeholder={t('explorer.searchPlaceholder')}
          aria-label={t('explorer.searchPlaceholder')}
          className="h-8 pl-8 pr-8 text-xs"
        />
        {filesState.treeSearch && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute right-3.5 top-1/2 size-7 -translate-y-1/2 text-muted-foreground"
            onClick={() => filesState.setTreeSearch('')}
            aria-label={t('list.clearSearch')}
          >
            <X className="size-3.5" />
          </Button>
        )}
      </div>

      <div
        className="min-h-0 flex-1 overflow-y-auto p-2"
        onClick={closeContextMenu}
        onContextMenu={(event) => openContextMenu(event, rootNode)}
        onDragEnter={(event) => {
          if (isExternalFileDrag(event)) {
            setExternalDragActive(true);
          }
        }}
        onDragLeave={(event) => {
          if (isExternalFileDrag(event) && !event.currentTarget.contains(event.relatedTarget)) {
            setExternalDragActive(false);
            setDropTargetPath(null);
          }
        }}
        onDragOver={(event) => handleDragOverNode(event, rootNode)}
        onDrop={(event) => handleDropNode(event, rootNode)}
      >
        <div
          className={cn(
            'mb-1 truncate rounded-md px-2 py-1 text-[11px] font-semibold uppercase text-muted-foreground',
            dropTargetPath === '' && 'bg-primary/10 text-primary ring-1 ring-primary/25'
          )}
          onDragOver={(event) => handleDragOverNode(event, rootNode)}
          onDrop={(event) => handleDropNode(event, rootNode)}
        >
          {rootNode.name}
        </div>
        {rootInlineDraft && (
          <SkillExplorerInlineInput
            depth={0}
            error={inlineDraft.error}
            initialValue={inlineDraft.value}
            label={rootInlineLabel}
            placeholder={rootInlinePlaceholder}
            type={inlineDraft.type}
            onCancel={clearInlineDraft}
            onSubmit={handleInlineSubmit}
          />
        )}
        {tree?.children?.length ? (
          <ul className="space-y-0.5">
            {tree.children.map((node) => (
              <SkillFileTreeItem
                key={`${node.type}:${node.path}`}
                dropTargetPath={dropTargetPath}
                inlineDraft={inlineDraft}
                node={node}
                activePath={filesState.activePath}
                dirtyPaths={filesState.dirtyPaths}
                expandedPaths={expandedPaths}
                forceExpanded={Boolean(filesState.treeSearch)}
                onDragEnd={() => {
                  setDraggedNode(null);
                  setDropTargetPath(null);
                }}
                onDragOverNode={handleDragOverNode}
                onDragStart={(target) => setDraggedNode(target)}
                onDropNode={handleDropNode}
                onExpandedChange={setPathExpanded}
                onInlineCancel={clearInlineDraft}
                onInlineSubmit={handleInlineSubmit}
                onOpenFile={openFile}
                onOpenContextMenu={openContextMenu}
                onStartRename={startInlineRename}
                onDeletePath={handleDeleteRequest}
              />
            ))}
          </ul>
        ) : !rootInlineDraft ? (
          <p className="px-3 py-8 text-center text-xs text-muted-foreground">
            {t('explorer.empty')}
          </p>
        ) : null}
      </div>

      <SkillExplorerContextMenu
        menu={contextMenu}
        onClose={closeContextMenu}
        onCreateFile={() =>
          startInlineCreate({ type: 'file', parentPath: getCreateParentPath(contextMenu?.node) })
        }
        onCreateFolder={() =>
          startInlineCreate({ type: 'folder', parentPath: getCreateParentPath(contextMenu?.node) })
        }
        onDelete={() => {
          if (contextMenu?.node) handleDeleteRequest(contextMenu.node);
          closeContextMenu();
        }}
        onRename={() => {
          if (contextMenu?.node?.path) startInlineRename(contextMenu.node);
        }}
      />
      <SkillDeleteDialog
        open={Boolean(deleteTarget)}
        target={deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        onConfirm={handleDeleteConfirm}
      />
    </aside>
  );
}

SkillFileExplorer.propTypes = {
  className: PropTypes.string,
  rootName: PropTypes.string.isRequired,
  filesState: PropTypes.object.isRequired,
  onOpenFile: PropTypes.func,
};
