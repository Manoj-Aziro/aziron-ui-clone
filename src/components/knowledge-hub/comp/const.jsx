import { DATA_EDIT, KHUB_RESOURCES, VIEW_KHUB } from '@/constants';
import apiClient from '@/lib/apiClient';
import { setResource, setTabValue } from '@/redux/slices/kHubSlice';
import { logIfNotProd } from '@/utils';
import { ArrowDown, ArrowUp, Command, Delete } from 'lucide-react';
import { toast } from 'sonner';
import { tabsList } from './tabs-list';
import { queryClient } from '@/lib/queryUtils';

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

async function handleDel(id) {
  try {
    await apiClient.delete(`/api/v1/vectordb/${id}`);

    toast.success('Knowledge hub deleted successfully.');

    queryClient.invalidateQueries({ queryKey: [KHUB_RESOURCES], refetchType: 'all' });
  } catch (err) {
    const msg = 'Failed to delete the knowledge hub';
    logIfNotProd(msg, err.message);
  }
}

export const POPOVER_BTNS = [
  {
    key: 'view',
    label: 'View',
    onClick: (info, dispatch) => handleViewOrEdit(info, dispatch, 'view'),
    className:
      'w-full justify-start py-2 text-start border-b border-border border-x-0 rounded-none border-t-0',
  },
  {
    key: 'edit',
    label: 'Edit',
    onClick: (info, dispatch) => handleViewOrEdit(info, dispatch, 'edit'),
    className:
      'w-full justify-start gap-0 pb-2 text-start border-b border-border border-x-0 rounded-none border-t-0',
  },
  {
    key: 'delete',
    label: (
      <>
        <span className="text-destructive ">Delete</span>
        <span className="flex gap-1">
          <Command size={16} className="mt-0.5" />
          <Delete size={16} className="mt-0.5" />
        </span>
      </>
    ),
    onClick: async (info) => await handleDel(info.row.original.id),
    className: 'flex justify-between w-full border-0 rounded-none py-0',
  },
];
