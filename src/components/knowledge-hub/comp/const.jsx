import { KHUB_RESOURCES } from '@/constants';
import { FILE_UPLOAD_MODE } from '@/constants/khub-constants';

export const FILE_STATUS_LABELS = {
  pending: { label: 'Pending', cls: 'bg-slate-100 text-slate-500' },
  uploaded: { label: 'Uploaded', cls: 'bg-gray-100 text-gray-600' },
  queued_for_extraction: { label: 'Queued', cls: 'bg-blue-100 text-blue-600' },
  processing: { label: 'Processing', cls: 'bg-yellow-100 text-yellow-700 animate-pulse' },
  completed: { label: 'Ready', cls: 'bg-green-100 text-green-700' },
  failed: { label: 'Failed', cls: 'bg-red-100 text-red-700' },
  partial: { label: 'Partial', cls: 'bg-orange-100 text-orange-700' },
};

export const ACTIVE_STATUSES = new Set([
  'pending',
  'uploaded',
  'processing',
  'queued_for_extraction',
]);
import apiClient from '@/lib/apiClient';
import { setResource, setTabValue, toggleModal } from '@/redux/slices/kHubSlice';
import { logIfNotProd } from '@/utils';
import { ArrowDown, ArrowUp, Command, Delete } from 'lucide-react';
import { toast } from 'sonner';
import { tabsList } from './tab-config';
import { queryClient } from '@/lib/queryUtils';

export const sortObj = {
  asc: <ArrowDown className="h-4" />,
  desc: <ArrowUp className="h-4" />,
};

export function handleViewOrEdit(info, dispatch, mode) {
  dispatch(setResource(info.row.original));
  dispatch(setTabValue(tabsList[3].val));

  dispatch(toggleModal(mode));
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
  }
}

export const POPOVER_BTNS = [
  {
    key: 'edit',
    label: 'Edit',
    onClick: (info, dispatch) => handleViewOrEdit(info, dispatch, FILE_UPLOAD_MODE.EDIT),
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
    onClick: async (info) => await deleteKnowledgeHub(info.row.original.id),
    className: 'flex justify-between w-full border-0 rounded-none py-0',
  },
];
