import PropTypes from 'prop-types';
import { FilePlus2, FolderPlus, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { buildSkillFileTree } from '@/components/skills/utils/skillFileTree';
import { normalizeTreePath } from '@/components/skills/utils/skillPaths';
import { validateDeletePath, validateTreePath } from '@/components/skills/utils/skillValidation';
import { SkillDeleteDialog } from './SkillDeleteDialog';
import { SkillFileTreeItem } from './SkillFileTreeItem';
import { SkillPathDialog } from './SkillPathDialog';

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

export function SkillFileExplorer({ rootName, filesState }) {
  const { t } = useTranslation('skills');
  const [pathDialog, setPathDialog] = useState(null);
  const [pathDialogError, setPathDialogError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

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

  const openPathDialog = (mode, target = null) => {
    setPathDialog({ mode, target });
    setPathDialogError('');
  };

  const closePathDialog = () => {
    setPathDialog(null);
    setPathDialogError('');
  };

  const handlePathSubmit = (value) => {
    const normalized = normalizeTreePath(value);
    const mode = pathDialog?.mode;
    const target = pathDialog?.target;
    const validationKey = validateTreePath({
      path: normalized,
      files: filesState.files,
      folders: filesState.folders,
      currentPath: target?.path,
    });

    if (validationKey) {
      setPathDialogError(t(validationKey));
      return;
    }

    if (mode === 'file') {
      filesState.addFile(normalized);
    } else if (mode === 'folder') {
      filesState.addFolder(normalized);
    } else if (mode === 'rename') {
      filesState.renamePath({ path: target.path, nextPath: normalized, type: target.type });
    }

    closePathDialog();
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

  return (
    <aside className="flex h-full min-h-0 w-full flex-col overflow-hidden border-r border-border bg-card md:w-[280px]">
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border px-3">
        <h2 className="text-sm font-semibold text-foreground">{t('explorer.title')}</h2>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label={t('explorer.newFile')}
            onClick={() => openPathDialog('file')}
          >
            <FilePlus2 className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label={t('explorer.newFolder')}
            onClick={() => openPathDialog('folder')}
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

      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {tree?.children?.length ? (
          <ul className="space-y-0.5">
            <li>
              <div className="mb-1 truncate px-2 py-1 text-[11px] font-semibold uppercase text-muted-foreground">
                {tree.name}
              </div>
              <ul className="space-y-0.5">
                {tree.children.map((node) => (
                  <SkillFileTreeItem
                    key={`${node.type}:${node.path}`}
                    node={node}
                    activePath={filesState.activePath}
                    dirtyPaths={filesState.dirtyPaths}
                    onOpenFile={filesState.openFile}
                    onRenamePath={(target) => openPathDialog('rename', target)}
                    onDeletePath={handleDeleteRequest}
                  />
                ))}
              </ul>
            </li>
          </ul>
        ) : (
          <p className="px-3 py-8 text-center text-xs text-muted-foreground">
            {t('explorer.empty')}
          </p>
        )}
      </div>

      {pathDialog && (
        <SkillPathDialog
          open={Boolean(pathDialog)}
          mode={pathDialog.mode}
          initialPath={pathDialog.target?.path || ''}
          error={pathDialogError}
          onOpenChange={(open) => {
            if (!open) closePathDialog();
          }}
          onSubmit={handlePathSubmit}
        />
      )}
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
  rootName: PropTypes.string.isRequired,
  filesState: PropTypes.object.isRequired,
};
