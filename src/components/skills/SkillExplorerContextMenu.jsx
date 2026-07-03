import PropTypes from 'prop-types';
import { FilePlus2, FolderPlus, Pencil, Trash2 } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';

const MenuButton = ({ children, className, onClick }) => (
  <button
    type="button"
    role="menuitem"
    className={cn(
      'flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs text-popover-foreground outline-none hover:bg-accent hover:text-accent-foreground focus:bg-accent',
      className
    )}
    onClick={onClick}
  >
    {children}
  </button>
);

MenuButton.propTypes = {
  children: PropTypes.node.isRequired,
  className: PropTypes.string,
  onClick: PropTypes.func.isRequired,
};

export function SkillExplorerContextMenu({
  menu,
  onClose,
  onCreateFile,
  onCreateFolder,
  onDelete,
  onRename,
}) {
  const { t } = useTranslation('skills');

  useEffect(() => {
    const close = () => onClose();
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') onClose();
    };

    window.addEventListener('click', close);
    window.addEventListener('contextmenu', close);
    window.addEventListener('keydown', closeOnEscape);

    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('contextmenu', close);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [onClose]);

  if (!menu) return null;

  const canRenameOrDelete = Boolean(menu.node?.path);

  return (
    <div
      role="menu"
      aria-label={t('explorer.contextMenu')}
      className="fixed z-[500] w-44 rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-md"
      style={{ left: menu.x, top: menu.y }}
      onClick={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.preventDefault()}
    >
      <MenuButton onClick={onCreateFile}>
        <FilePlus2 className="size-3.5" />
        {t('explorer.newFile')}
      </MenuButton>
      <MenuButton onClick={onCreateFolder}>
        <FolderPlus className="size-3.5" />
        {t('explorer.newFolder')}
      </MenuButton>
      {canRenameOrDelete && <div className="-mx-1 my-1 h-px bg-muted" />}
      {canRenameOrDelete && (
        <MenuButton onClick={onRename}>
          <Pencil className="size-3.5" />
          {t('explorer.rename')}
        </MenuButton>
      )}
      {canRenameOrDelete && (
        <MenuButton className="text-destructive hover:text-destructive" onClick={onDelete}>
          <Trash2 className="size-3.5" />
          {t('explorer.delete')}
        </MenuButton>
      )}
    </div>
  );
}

SkillExplorerContextMenu.propTypes = {
  menu: PropTypes.shape({
    node: PropTypes.shape({
      path: PropTypes.string,
      type: PropTypes.oneOf(['file', 'folder']).isRequired,
    }).isRequired,
    x: PropTypes.number.isRequired,
    y: PropTypes.number.isRequired,
  }),
  onClose: PropTypes.func.isRequired,
  onCreateFile: PropTypes.func.isRequired,
  onCreateFolder: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
  onRename: PropTypes.func.isRequired,
};
