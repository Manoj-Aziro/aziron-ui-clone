import { DATA_EDIT, KHUB_RESOURCES, VIEW_KHUB } from '@/constants';
import apiClient from '@/lib/apiClient';
import { setResource, setTabValue } from '@/redux/slices/kHubSlice';
import { logIfNotProd } from '@/utils';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { toast } from 'sonner';
import { tabsList } from './tabs-list';
import { queryClient } from '@/lib/queryUtils';

export const sortObj = {
  asc: <ArrowDown className="h-4" />,
  desc: <ArrowUp className="h-4" />,
};

export function handleViewOrEdit(info, dispatch, mode) {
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
