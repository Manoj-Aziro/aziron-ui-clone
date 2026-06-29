import { useCallback, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { SKILLS_QUERY_KEY } from '@/components/skills/constants';
import {
  prepareSkillImportItems,
  SKILL_BULK_IMPORT_STATUS,
} from '@/components/skills/utils/skillBulkImport';
import { createSkill } from '@/services/apiService';

const getApiErrorMessage = (error) =>
  error?.response?.data?.detail ||
  error?.response?.data?.message ||
  error?.message ||
  'Upload failed';

const countItems = (items) =>
  items.reduce(
    (counts, item) => {
      counts.total += 1;
      counts[item.status] = (counts[item.status] || 0) + 1;
      return counts;
    },
    {
      created: 0,
      failed: 0,
      ready: 0,
      skipped: 0,
      total: 0,
      uploading: 0,
    }
  );

export function useSkillBulkUpload() {
  const { t } = useTranslation('skills');
  const queryClient = useQueryClient();
  const inputRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [reading, setReading] = useState(false);
  const [uploading, setUploading] = useState(false);

  const counts = useMemo(() => countItems(items), [items]);
  const uploadableCount = counts.ready;
  const completedCount = counts.created + counts.failed + counts.skipped;
  const canUpload = uploadableCount > 0 && !reading && !uploading;

  const updateItem = useCallback((id, patch) => {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }, []);

  const openDialog = useCallback(() => {
    setOpen(true);
  }, []);

  const closeDialog = useCallback(
    (nextOpen) => {
      if (uploading) {
        return;
      }

      setOpen(nextOpen);
    },
    [uploading]
  );

  const reset = useCallback(() => {
    setItems([]);

    if (inputRef.current) {
      inputRef.current.value = '';
    }
  }, []);

  const browse = useCallback(() => {
    inputRef.current?.click();
  }, []);

  const handleFilesSelected = useCallback(
    async (fileList) => {
      const selectedFiles = Array.from(fileList || []);

      if (selectedFiles.length === 0) {
        reset();
        return;
      }

      setReading(true);

      try {
        const prepared = await prepareSkillImportItems(selectedFiles);
        setItems(prepared);

        const nextCounts = countItems(prepared);

        if (prepared.length === 0 || nextCounts.ready === 0) {
          toast.warning(t('bulk.allSkipped'));
        } else if (nextCounts.skipped > 0) {
          toast.warning(t('bulk.skippedWarning', { count: nextCounts.skipped }));
        }
      } catch {
        setItems([]);
        toast.error(t('bulk.selectionFailed'));
      } finally {
        setReading(false);
      }
    },
    [reset, t]
  );

  const upload = useCallback(async () => {
    if (!canUpload) {
      return;
    }

    setUploading(true);

    const snapshot = items.filter((item) => item.status === SKILL_BULK_IMPORT_STATUS.READY);
    let created = 0;
    let failed = 0;

    for (const item of snapshot) {
      updateItem(item.id, { status: SKILL_BULK_IMPORT_STATUS.UPLOADING });

      try {
        await createSkill(item.payload);
        updateItem(item.id, { status: SKILL_BULK_IMPORT_STATUS.CREATED });
        created += 1;
      } catch (error) {
        updateItem(item.id, {
          errorMessage: getApiErrorMessage(error),
          status: SKILL_BULK_IMPORT_STATUS.FAILED,
        });
        failed += 1;
      }
    }

    setUploading(false);
    queryClient.invalidateQueries({ queryKey: [SKILLS_QUERY_KEY] });

    const toastMessage = t('bulk.summary', {
      created,
      failed,
      skipped: counts.skipped,
    });

    if (failed > 0) {
      toast.warning(toastMessage);
    } else {
      toast.success(toastMessage);
    }
  }, [canUpload, counts.skipped, items, queryClient, t, updateItem]);

  return {
    browse,
    canUpload,
    closeDialog,
    completedCount,
    counts,
    handleFilesSelected,
    inputRef,
    items,
    open,
    openDialog,
    reading,
    reset,
    setOpen: closeDialog,
    upload,
    uploading,
  };
}
