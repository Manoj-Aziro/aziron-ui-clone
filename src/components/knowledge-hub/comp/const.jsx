import { DATA_EDIT, KHUB_RESOURCES, VIEW_KHUB } from '@/constants';
import apiClient from '@/lib/apiClient';
import { queryClient } from '@/main';
import { setResource, setTabValue } from '@/redux/slices/kHubSlice';
import { logIfNotProd } from '@/utils';
import { ArrowDown, ArrowUp, Edit, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { tabsList } from './tabs-list';

export const sortObj = {
  asc: <ArrowDown className="h-4" />,
  desc: <ArrowUp className="h-4" />,
};

function handleViewOrEdit(info, dispatch, mode) {
  const btn = document.getElementById(VIEW_KHUB);

  btn.attributes[DATA_EDIT].value = mode;

  dispatch(setResource(info.row.original));
  dispatch(setTabValue(tabsList[1].val));

  btn.click();
}

export async function deleteKnowledgeHub(id) {
  try {
    await apiClient.delete(`/api/v1/vectordb/${id}`);

    toast.success('Knowledge hub deleted successfully.');

    queryClient.invalidateQueries({ queryKey: [KHUB_RESOURCES], refetchType: 'all' });
  } catch (err) {
    const msg = 'Failed to delete the knowledge hub';
    toast.error(msg);
    logIfNotProd(msg, err.message);
    throw err;
  }
}

export const POPOVER_BTNS = [
  // {
  //   key: 'view',
  //   label: 'View',
  //   onClick: (info, dispatch) => handleViewOrEdit(info, dispatch, 'view'),
  //   className:
  //     'w-full justify-start py-2 text-start border-b border-border border-x-0 rounded-none border-t-0',
  // },
  {
    key: 'edit',
    label: (
      <span className="flex items-center gap-2 text-sm">
        <Edit className="h-4 w-4" />
        <span>Edit</span>
      </span>
    ),
    onClick: (info, dispatch) => handleViewOrEdit(info, dispatch, 'edit'),
    className:
      'w-full justify-start gap-0 pb-2 text-start border-b border-border border-x-0 rounded-none border-t-0 bg-unset hover:bg-muted',
  },
  {
    key: 'delete',
    label: (
      <span className="flex items-center gap-2 text-sm text-destructive">
        <Trash2 className="h-4 w-4" />
        <span>Delete</span>
      </span>
    ),
    className: 'flex justify-between w-full border-0 rounded-none py-0 bg-unset hover:bg-muted',
  },
];
