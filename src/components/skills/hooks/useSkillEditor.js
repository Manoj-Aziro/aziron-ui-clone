import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import {
  DEFAULT_SKILL_FILE,
  DEFAULT_SKILL_VISIBILITY,
  SKILLS_QUERY_KEY,
} from '@/components/skills/constants';
import { useSkillFiles } from '@/components/skills/hooks/useSkillFiles';
import { useSkillUnsavedChangesGuard } from '@/components/skills/hooks/useSkillUnsavedChangesGuard';
import {
  getDefaultSkillMarkdown,
  slugifySkillName,
  toApiFilePath,
} from '@/components/skills/utils/skillPaths';
import {
  normalizeSkill,
  normalizeSkillVersionsResponse,
} from '@/components/skills/utils/skillNormalizers';
import {
  isValidReleaseVersion,
  validateSkillForSave,
} from '@/components/skills/utils/skillValidation';
import {
  createSkill,
  downloadSkillBundle,
  getSkill,
  lintSkill,
  listSkillVersions,
  releaseSkill,
  updateSkillFiles,
  updateSkillMetadata,
} from '@/services/apiService';

const createBlankSkillFile = () => ({
  path: DEFAULT_SKILL_FILE,
  content: getDefaultSkillMarkdown(),
  is_executable: false,
});

const makeInitialMetadata = () => ({
  id: '',
  name: '',
  description: '',
  slug: '',
  visibility: DEFAULT_SKILL_VISIBILITY,
});

const toApiFiles = ({ files, slug, pathSet = null }) =>
  files
    .filter((file) => !pathSet || pathSet.has(file.path))
    .map((file) => ({
      file_path: toApiFilePath(file.path, slug),
      content: file.content,
      is_executable: Boolean(file.is_executable),
    }));

export function useSkillEditor() {
  const { t } = useTranslation('skills');
  const navigate = useNavigate();
  const { skillId } = useParams();
  const queryClient = useQueryClient();
  const isCreateMode = !skillId;
  const hydratedSkillIdRef = useRef(null);
  const [metadata, setMetadata] = useState(makeInitialMetadata);
  const [initialMetadata, setInitialMetadata] = useState(makeInitialMetadata);
  const [showCreateOverlay, setShowCreateOverlay] = useState(isCreateMode);
  const [releaseDialogOpen, setReleaseDialogOpen] = useState(false);
  const [releasePanelOpen, setReleasePanelOpen] = useState(true);
  const [saveCompletedAt, setSaveCompletedAt] = useState(null);
  const filesState = useSkillFiles([createBlankSkillFile()]);
  const { resetFiles, updateFileContent } = filesState;

  const skillQuery = useQuery({
    queryKey: [SKILLS_QUERY_KEY, 'detail', skillId],
    enabled: !isCreateMode,
    queryFn: async () => {
      const response = await getSkill(skillId);
      return normalizeSkill(response);
    },
  });

  const versionsQuery = useQuery({
    queryKey: [SKILLS_QUERY_KEY, 'versions', skillId],
    enabled: !isCreateMode && Boolean(skillId),
    queryFn: async () => {
      const response = await listSkillVersions(skillId);
      return normalizeSkillVersionsResponse(response);
    },
  });

  useEffect(() => {
    if (isCreateMode) {
      hydratedSkillIdRef.current = null;
      setMetadata(makeInitialMetadata());
      setInitialMetadata(makeInitialMetadata());
      resetFiles([createBlankSkillFile()]);
      setShowCreateOverlay(true);
      return;
    }

    if (!skillQuery.data || hydratedSkillIdRef.current === skillQuery.data.id) {
      return;
    }

    const nextMetadata = {
      id: skillQuery.data.id,
      name: skillQuery.data.name,
      description: skillQuery.data.description,
      slug: skillQuery.data.slug,
      visibility: skillQuery.data.visibility || DEFAULT_SKILL_VISIBILITY,
    };

    hydratedSkillIdRef.current = skillQuery.data.id;
    setMetadata(nextMetadata);
    setInitialMetadata(nextMetadata);
    resetFiles(skillQuery.data.files);
    setShowCreateOverlay(false);
  }, [isCreateMode, resetFiles, skillQuery.data]);

  const effectiveSlug = metadata.slug || slugifySkillName(metadata.name);
  const metadataDirty = useMemo(
    () =>
      metadata.name !== initialMetadata.name ||
      metadata.description !== initialMetadata.description ||
      metadata.visibility !== initialMetadata.visibility ||
      metadata.slug !== initialMetadata.slug,
    [initialMetadata, metadata]
  );
  const hasUnsavedChanges = metadataDirty || filesState.isDirty;

  const invalidateSkillQueries = useCallback(
    (id = skillId) => {
      queryClient.invalidateQueries({ queryKey: [SKILLS_QUERY_KEY, 'list'] });
      if (id) {
        queryClient.invalidateQueries({ queryKey: [SKILLS_QUERY_KEY, 'detail', id] });
        queryClient.invalidateQueries({ queryKey: [SKILLS_QUERY_KEY, 'versions', id] });
      }
    },
    [queryClient, skillId]
  );

  const { mutateAsync: createSkillAsync, isPending: creatingSkill } = useMutation({
    mutationFn: createSkill,
  });

  const { mutateAsync: updateSkillMetadataAsync, isPending: updatingMetadata } = useMutation({
    mutationFn: ({ id, payload }) => updateSkillMetadata(id, payload),
  });

  const { mutateAsync: updateSkillFilesAsync, isPending: updatingFiles } = useMutation({
    mutationFn: ({ id, payload }) => updateSkillFiles(id, payload),
  });

  const { mutateAsync: releaseSkillAsync, isPending: releasingSkill } = useMutation({
    mutationFn: ({ id, payload }) => releaseSkill(id, payload),
  });

  const { mutateAsync: downloadSkillBundleAsync } = useMutation({
    mutationFn: ({ version }) => downloadSkillBundle(skillId, version),
  });

  const saving = creatingSkill || updatingMetadata || updatingFiles;

  const handleCreateOverlaySubmit = useCallback(
    ({ name, description }) => {
      const nextSlug = slugifySkillName(name);
      const nextMetadata = {
        ...metadata,
        name,
        description,
        slug: nextSlug,
        visibility: DEFAULT_SKILL_VISIBILITY,
      };

      setMetadata(nextMetadata);
      setInitialMetadata((current) => ({ ...current, slug: nextSlug }));
      updateFileContent(DEFAULT_SKILL_FILE, getDefaultSkillMarkdown({ name, description }));
      setShowCreateOverlay(false);
    },
    [metadata, updateFileContent]
  );

  const saveSkill = useCallback(async () => {
    const validationKey = validateSkillForSave({ metadata, files: filesState.files });
    if (validationKey) {
      toast.error(t(validationKey));
      return false;
    }

    const slug = effectiveSlug;

    try {
      if (isCreateMode) {
        const payload = {
          slug,
          name: metadata.name.trim(),
          description: metadata.description.trim(),
          visibility: DEFAULT_SKILL_VISIBILITY,
          files: toApiFiles({ files: filesState.files, slug }),
        };
        const response = await createSkillAsync(payload);
        const created = normalizeSkill(response);
        const createdId = created.id || response?.data?.id || response?.data?.data?.id;

        invalidateSkillQueries(createdId);
        setSaveCompletedAt(Date.now());

        if (createdId) {
          navigate(`/skills/${createdId}/edit`, { replace: true });
        }

        return true;
      }

      await updateSkillMetadataAsync({
        id: skillId,
        payload: {
          name: metadata.name.trim(),
          description: metadata.description.trim(),
          visibility: metadata.visibility || DEFAULT_SKILL_VISIBILITY,
        },
      });

      if (filesState.dirtyPaths.size > 0 || filesState.deletedPaths.size > 0) {
        await updateSkillFilesAsync({
          id: skillId,
          payload: {
            files: toApiFiles({
              files: filesState.files,
              slug,
              pathSet: filesState.dirtyPaths,
            }),
            deleted_files: Array.from(filesState.deletedPaths).map((path) =>
              toApiFilePath(path, slug)
            ),
          },
        });
      }

      const nextMetadata = {
        id: skillId,
        name: metadata.name,
        description: metadata.description,
        slug,
        visibility: metadata.visibility || DEFAULT_SKILL_VISIBILITY,
      };

      setInitialMetadata(nextMetadata);
      resetFiles(filesState.files, {
        activePath: filesState.activePath,
        folders: filesState.folders,
        openPaths: filesState.openPaths,
      });
      invalidateSkillQueries(skillId);
      setSaveCompletedAt(Date.now());
      return true;
    } catch (error) {
      toast.error(error?.response?.data?.message || error?.message || t('list.loadFailed'));
      return false;
    }
  }, [
    createSkillAsync,
    effectiveSlug,
    filesState,
    invalidateSkillQueries,
    isCreateMode,
    metadata,
    navigate,
    resetFiles,
    skillId,
    t,
    updateSkillFilesAsync,
    updateSkillMetadataAsync,
  ]);

  const {
    confirmOpen: unsavedChangesDialogOpen,
    requestNavigation: requestUnsavedNavigation,
    stay: stayOnEditor,
    discardAndContinue: discardUnsavedChanges,
    saveAndContinue: saveUnsavedChanges,
  } = useSkillUnsavedChangesGuard({
    hasUnsavedChanges,
    onSave: saveSkill,
    reloadMessage: t('unsavedChanges.reloadWarning'),
  });

  const goBack = useCallback(() => {
    requestUnsavedNavigation(() => navigate('/skills'));
  }, [navigate, requestUnsavedNavigation]);

  const createRelease = useCallback(
    async (version) => {
      const trimmedVersion = String(version || '').trim();

      if (!isValidReleaseVersion(trimmedVersion)) {
        toast.error(t('releaseDialog.invalidVersion'));
        return false;
      }

      const validationKey = validateSkillForSave({ metadata, files: filesState.files });
      if (validationKey) {
        toast.error(t(validationKey));
        return false;
      }

      if (isCreateMode || hasUnsavedChanges) {
        toast.error(t('releases.saveFirst'));
        return false;
      }

      // Lint SKILL.md with the SAME validator Release uses server-side, so authors
      // are blocked here instead of getting a 422 after Publish. Best-effort: a lint
      // outage never blocks an otherwise-valid release.
      const skillMd = filesState.files.find((f) => String(f.path || '').endsWith('SKILL.md'));
      if (skillMd) {
        try {
          const lintRes = await lintSkill(skillId, { content: skillMd.content });
          const result = lintRes?.data;
          if (result && result.ok === false) {
            const firstError = (result.issues || []).find((i) => i.severity === 'error');
            toast.error(
              t('releases.lintFailed', {
                defaultValue: 'Fix SKILL.md before releasing: {{message}}',
                message: firstError?.message || 'invalid frontmatter',
              })
            );
            return false;
          }
        } catch {
          // ignore — lint is advisory and must not block a valid release
        }
      }

      try {
        await releaseSkillAsync({
          id: skillId,
          payload: {
            version: trimmedVersion,
            release_notes: '',
          },
        });
        toast.success(t('releaseDialog.created', { version: trimmedVersion }));
        setReleaseDialogOpen(false);
        invalidateSkillQueries(skillId);
        return true;
      } catch (error) {
        toast.error(error?.response?.data?.message || error?.message || t('list.loadFailed'));
        return false;
      }
    },
    [
      filesState.files,
      hasUnsavedChanges,
      invalidateSkillQueries,
      isCreateMode,
      metadata,
      releaseSkillAsync,
      skillId,
      t,
    ]
  );

  const downloadVersion = useCallback(
    async (version) => {
      try {
        const response = await downloadSkillBundleAsync({ version });
        const blob = response?.data instanceof Blob ? response.data : new Blob([response?.data]);
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `${effectiveSlug}-${version}.tar.gz`;
        anchor.click();
        URL.revokeObjectURL(url);
      } catch (error) {
        toast.error(error?.response?.data?.message || error?.message || t('list.loadFailed'));
      }
    },
    [downloadSkillBundleAsync, effectiveSlug, t]
  );

  return {
    isCreateMode,
    skillId,
    metadata,
    setMetadata,
    initialMetadata,
    effectiveSlug,
    showCreateOverlay,
    setShowCreateOverlay,
    releaseDialogOpen,
    setReleaseDialogOpen,
    releasePanelOpen,
    setReleasePanelOpen,
    filesState,
    versions: versionsQuery.data ?? [],
    versionsLoading: versionsQuery.isLoading,
    loading: skillQuery.isLoading,
    error: skillQuery.error,
    saving,
    saveCompletedAt,
    releasing: releasingSkill,
    hasUnsavedChanges,
    canRelease: !isCreateMode && !hasUnsavedChanges,
    saveSkill,
    handleCreateOverlaySubmit,
    createRelease,
    downloadVersion,
    goBack,
    unsavedChangesDialogOpen,
    saveUnsavedChanges,
    discardUnsavedChanges,
    stayOnEditor,
  };
}
