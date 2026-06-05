import { Button } from '@/components/ui/button';
import { Edit, MoreHorizontal, Trash2 } from 'lucide-react';
import PropTypes from 'prop-types';
import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Popover, PopoverContent, PopoverTrigger } from '../../ui/popover';
import { handleViewOrEdit } from './const';

export default function KHubActions({ info, onDeleteClick }) {
  const dispatch = useDispatch();
  const [menuOpen, setMenuOpen] = useState(false);
  const resource = info.row.original;
  const { t } = useTranslation('knowledgeHub', { keyPrefix: 'table.actionBtns' });

  if (!resource.is_owned) return null;

  const handleEdit = () => {
    handleViewOrEdit(info, dispatch, 'edit');
    setMenuOpen(false);
  };

  const handleDelete = () => {
    setMenuOpen(false);
    onDeleteClick(resource);
  };

  return (
    <Popover open={menuOpen} onOpenChange={setMenuOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Actions" className="w-7 h-7 rounded">
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-32 p-1 space-y-1">
        <Button
          variant="outline"
          className="w-full justify-start gap-2 pb-2 text-start rounded-md border-0 bg-unset hover:bg-muted"
          onClick={handleEdit}
        >
          <Edit className="h-4 w-4" />
          {t('edit', 'Edit')}
        </Button>
        <div className="my-1 h-px bg-border" />
        <Button
          variant="outline"
          className="w-full gap-2 justify-start pb-2 text-start text-destructive rounded-md border-0 bg-unset hover:bg-muted hover:text-destructive"
          onClick={handleDelete}
        >
          <Trash2 className="h-4 w-4" />
          {t('delete', 'Delete')}
        </Button>
      </PopoverContent>
    </Popover>
  );
}

KHubActions.propTypes = {
  info: PropTypes.object.isRequired,
  onDeleteClick: PropTypes.func.isRequired,
};
