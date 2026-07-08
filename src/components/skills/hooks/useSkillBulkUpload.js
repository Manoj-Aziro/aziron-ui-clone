import { useCallback, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { SKILLS_QUERY_KEY } from '@/components/skills/constants';
import {
  SKILL_BULK_INITIAL_RELEASE_VERSION,
  prepareSkillImportItems,
  isRecoverableSkillSlugConflict,
  readDroppedFolders,
  SKILL_BULK_IMPORT_REASON,
  SKILL_BULK_IMPORT_STATUS,
} from '@/components/skills/utils/skillBulkImport';
import { normalizeSkill } from '@/components/skills/utils/skillNormalizers';
import { toApiFilePath } from '@/components/skills/utils/skillPaths';
import {
  createSkill,
  getSkill,
  releaseSkill,
  resolveSkill,
  updateSkillFiles,
  updateSkillMetadata,
} from '@/services/apiService';

const getApiErrorMessage = (error) =>
  error?.response?.data?.detail ||
  error?.response?.data?.message ||
  error?.response?.data?.error ||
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
      blocked: 0,
      created: 0,
      failed: 0,
      ready: 0,
      releasing: 0,
      skipped: 0,
      total: 0,
      updated: 0,
      updating: 0,
      uploading: 0,
    }
  );

const DUPLICATE_BLOCKING_STATUSES = new Set([
  SKILL_BULK_IMPORT_STATUS.READY,
  SKILL_BULK_IMPORT_STATUS.UPLOADING,
  SKILL_BULK_IMPORT_STATUS.RELEASING,
  SKILL_BULK_IMPORT_STATUS.BLOCKED,
  SKILL_BULK_IMPORT_STATUS.UPDATING,
  SKILL_BULK_IMPORT_STATUS.UPDATED,
  SKILL_BULK_IMPORT_STATUS.CREATED,
]);

const getUniqueImportItemId = (preferredId, existingIds) => {
  const baseId = preferredId || `skill-${existingIds.size + 1}`;

  if (!existingIds.has(baseId)) {
    return baseId;
  }

  let index = 2;
  let nextId = `${baseId}-${index}`;

  while (existingIds.has(nextId)) {
    index += 1;
    nextId = `${baseId}-${index}`;
  }

  return nextId;
};

const prepareItemsForAppend = (currentItems, incomingItems) => {
  const existingIds = new Set(currentItems.map((item) => item.id));
  const existingSlugs = new Set(
    currentItems
      .filter((item) => item.slug && DUPLICATE_BLOCKING_STATUSES.has(item.status))
      .map((item) => item.slug)
  );

  return incomingItems.map((item) => {
    let nextItem = item;

    if (item.status === SKILL_BULK_IMPORT_STATUS.READY) {
      if (existingSlugs.has(item.slug)) {
        nextItem = {
          ...item,
          payload: null,
          reason: SKILL_BULK_IMPORT_REASON.DUPLICATE_SLUG,
          status: SKILL_BULK_IMPORT_STATUS.SKIPPED,
        };
      } else if (item.slug) {
        existingSlugs.add(item.slug);
      }
    }

    const id = getUniqueImportItemId(
      nextItem.id || nextItem.folderName || nextItem.slug,
      existingIds
    );
    existingIds.add(id);

    return {
      ...nextItem,
      id,
    };
  });
};

const getCreatedSkillId = (response) => {
  const payload = response?.data ?? response;

  return (
    payload?.id ??
    payload?.skill_id ??
    payload?.uuid ??
    payload?.skill?.id ??
    payload?.skill?.skill_id ??
    payload?.data?.id ??
    payload?.data?.skill_id ??
    payload?.data?.skill?.id ??
    ''
  );
};

const getReleaseVersion = (response) => {
  const payload = response?.data ?? response;

  return (
    payload?.version ??
    payload?.version_number ??
    payload?.versionNumber ??
    payload?.data?.version ??
    payload?.data?.version_number ??
    payload?.release?.version ??
    ''
  );
};

const toUploadedApiFiles = (item, slug = item?.slug) =>
  (item?.files || []).map((file) => ({
    content: file.content,
    file_path: toApiFilePath(file.path, slug),
    is_executable: Boolean(file.is_executable),
  }));

const toDeletedApiFiles = ({ existingSkill, item, slug }) => {
  const uploadedPaths = new Set((item?.files || []).map((file) => file.path));
  const existingFiles = Array.isArray(existingSkill?.files) ? existingSkill.files : [];

  return existingFiles
    .filter((file) => file.path && !uploadedPaths.has(file.path))
    .map((file) => toApiFilePath(file.path, slug));
};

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
  const hasBlockedConflicts = counts.blocked > 0 || counts.updating > 0;
  const completedCount =
    counts.created + counts.updated + counts.failed + counts.skipped + counts.blocked;
  const canUpload = uploadableCount > 0 && !reading && !uploading && counts.updating === 0;

  const updateItem = useCallback((id, patch) => {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }, []);

  const openDialog = useCallback(() => {
    setOpen(true);
  }, []);

  const reset = useCallback(() => {
    setItems([]);

    if (inputRef.current) {
      inputRef.current.value = '';
    }
  }, []);

  const closeDialog = useCallback(
    (nextOpen) => {
      if (!nextOpen && (uploading || hasBlockedConflicts)) {
        return;
      }

      if (!nextOpen) {
        reset();
      }

      setOpen(nextOpen);
    },
    [hasBlockedConflicts, reset, uploading]
  );

  const browse = useCallback(() => {
    inputRef.current?.click();
  }, []);

  const handleFilesSelected = useCallback(
    async (fileList) => {
      const selectedFiles = Array.from(fileList || []);

      if (selectedFiles.length === 0) {
        return;
      }

      setReading(true);

      try {
        const prepared = await prepareSkillImportItems(selectedFiles);
        const appended = prepareItemsForAppend(items, prepared);
        setItems((current) => [...current, ...appended]);

        const nextCounts = countItems(appended);

        if (appended.length === 0 || nextCounts.ready === 0) {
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
    [items, t]
  );

  const handleFolderDrop = useCallback(
    async (dataTransfer) => {
      if (reading || uploading || hasBlockedConflicts) return;
      try {
        const files = await readDroppedFolders(dataTransfer);
        await handleFilesSelected(files);
      } catch {
        toast.error(t('bulk.selectionFailed'));
      }
    },
    [handleFilesSelected, hasBlockedConflicts, reading, t, uploading]
  );

  const upload = useCallback(async () => {
    if (!canUpload) {
      return;
    }

    setUploading(true);

    const snapshot = items.filter((item) => item.status === SKILL_BULK_IMPORT_STATUS.READY);
    let created = 0;
    let failed = 0;
    let blocked = 0;

    for (const item of snapshot) {
      updateItem(item.id, { status: SKILL_BULK_IMPORT_STATUS.UPLOADING });

      try {
        const response = await createSkill(item.payload);
        const skillId = getCreatedSkillId(response);

        if (!skillId) {
          throw new Error(t('bulk.missingCreatedSkillId'));
        }

        updateItem(item.id, {
          createdSkillId: skillId,
          status: SKILL_BULK_IMPORT_STATUS.RELEASING,
        });

        try {
          await releaseSkill(skillId, {
            version: SKILL_BULK_INITIAL_RELEASE_VERSION,
            release_notes: '',
          });
        } catch (releaseError) {
          throw new Error(
            t('bulk.releaseFailed', {
              message: getApiErrorMessage(releaseError),
            })
          );
        }

        updateItem(item.id, {
          releaseVersion: SKILL_BULK_INITIAL_RELEASE_VERSION,
          status: SKILL_BULK_IMPORT_STATUS.CREATED,
        });
        created += 1;
      } catch (error) {
        if (isRecoverableSkillSlugConflict(error)) {
          try {
            const resolved = normalizeSkill(await resolveSkill(item.slug));
            const existingSkillId = resolved.id;

            if (!existingSkillId) {
              throw new Error(t('bulk.missingExistingSkillId'));
            }

            updateItem(item.id, {
              errorMessage: t('bulk.conflictDetail', { slug: item.slug }),
              existingSkillId,
              existingSkill: resolved,
              status: SKILL_BULK_IMPORT_STATUS.BLOCKED,
            });
            blocked += 1;
          } catch (resolveError) {
            updateItem(item.id, {
              errorMessage: getApiErrorMessage(resolveError),
              status: SKILL_BULK_IMPORT_STATUS.FAILED,
            });
            failed += 1;
          }
          continue;
        }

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
      blocked,
      skipped: counts.skipped,
      updated: counts.updated,
    });

    if (failed > 0 || blocked > 0) {
      toast.warning(toastMessage);
    } else {
      toast.success(toastMessage);
    }
  }, [canUpload, counts.skipped, counts.updated, items, queryClient, t, updateItem]);

  const skipConflict = useCallback(
    (item) => {
      if (item?.status !== SKILL_BULK_IMPORT_STATUS.BLOCKED) {
        return;
      }

      updateItem(item.id, {
        errorMessage: '',
        reason: SKILL_BULK_IMPORT_REASON.USER_SKIPPED_CONFLICT,
        status: SKILL_BULK_IMPORT_STATUS.SKIPPED,
      });
    },
    [updateItem]
  );

  const updateConflict = useCallback(
    async (item) => {
      if (uploading || !item?.existingSkillId || item.status !== SKILL_BULK_IMPORT_STATUS.BLOCKED) {
        return;
      }

      updateItem(item.id, {
        errorMessage: '',
        status: SKILL_BULK_IMPORT_STATUS.UPDATING,
      });

      try {
        const existingSkill = normalizeSkill(await getSkill(item.existingSkillId));
        const slug = existingSkill.slug || item.slug;
        const releaseResponse = await (async () => {
          await updateSkillMetadata(item.existingSkillId, {
            name: item.name.trim(),
            description: item.description.trim(),
            visibility: existingSkill.visibility || item.payload?.visibility || 'private',
          });

          await updateSkillFiles(item.existingSkillId, {
            files: toUploadedApiFiles(item, slug),
            deleted_files: toDeletedApiFiles({ existingSkill, item, slug }),
          });

          return releaseSkill(item.existingSkillId, {
            release_notes: '',
          });
        })();

        updateItem(item.id, {
          existingSkill,
          releaseVersion: getReleaseVersion(releaseResponse),
          status: SKILL_BULK_IMPORT_STATUS.UPDATED,
        });
        queryClient.invalidateQueries({ queryKey: [SKILLS_QUERY_KEY] });
        toast.success(t('bulk.updateSuccess', { name: item.name }));
      } catch (error) {
        updateItem(item.id, {
          errorMessage: t('bulk.updateFailed', {
            message: getApiErrorMessage(error),
          }),
          status: SKILL_BULK_IMPORT_STATUS.FAILED,
        });
        toast.error(t('bulk.updateFailed', { message: getApiErrorMessage(error) }));
      }
    },
    [queryClient, t, updateItem, uploading]
  );

  return {
    browse,
    canUpload,
    closeDialog,
    completedCount,
    counts,
    handleFilesSelected,
    handleFolderDrop,
    hasBlockedConflicts,
    inputRef,
    items,
    open,
    openDialog,
    reading,
    reset,
    setOpen: closeDialog,
    skipConflict,
    updateConflict,
    upload,
    uploading,
  };
}
