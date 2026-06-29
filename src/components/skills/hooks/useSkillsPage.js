import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import {
  DEFAULT_SKILL_PAGE_SIZE,
  SKILL_PAGE_SIZE_OPTIONS,
  SKILLS_QUERY_KEY,
} from '@/components/skills/constants';
import { normalizeSkillsListResponse } from '@/components/skills/utils/skillNormalizers';
import { deleteSkill, listSkills } from '@/services/apiService';
import { useSkillBulkUpload } from './useSkillBulkUpload';

const isPublicSkill = (skill) => skill.visibility === 'public';
const isReleasedSkill = (skill) => Boolean(skill.latest_version ?? skill.latestVersion);
const getSkillSelectionId = (skill) => String(skill?.id ?? '');
const canSelectSkill = (skill) => Boolean(getSkillSelectionId(skill)) && !skill?.read_only;

export function useSkillsPage() {
  const { t } = useTranslation('skills');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [statFilter, setStatFilter] = useState(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(DEFAULT_SKILL_PAGE_SIZE);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [selectedSkillIds, setSelectedSkillIds] = useState(() => new Set());
  const bulkUpload = useSkillBulkUpload();

  const offset = pageIndex * pageSize;

  const skillsQuery = useQuery({
    queryKey: [SKILLS_QUERY_KEY, 'list', { q: searchQuery, limit: pageSize, offset }],
    queryFn: async () => {
      const response = await listSkills({ q: searchQuery, limit: pageSize, offset });
      return normalizeSkillsListResponse(response, { limit: pageSize, offset });
    },
    placeholderData: (previous) => previous,
  });

  const skills = useMemo(() => skillsQuery.data?.items ?? [], [skillsQuery.data?.items]);
  const metadata = skillsQuery.data?.metadata ?? {
    total_items: 0,
    limit: pageSize,
    offset,
    has_more: false,
  };

  const filteredSkills = useMemo(
    () =>
      skills.filter((skill) => {
        if (statFilter === 'public') return isPublicSkill(skill);
        if (statFilter === 'private') return !isPublicSkill(skill);
        if (statFilter === 'released') return isReleasedSkill(skill);
        if (statFilter === 'draft') return !isReleasedSkill(skill);
        return true;
      }),
    [skills, statFilter]
  );

  const counts = useMemo(
    () => ({
      all: metadata.total_items || skills.length,
      public: skills.filter(isPublicSkill).length,
      private: skills.filter((skill) => !isPublicSkill(skill)).length,
      released: skills.filter(isReleasedSkill).length,
      draft: skills.filter((skill) => !isReleasedSkill(skill)).length,
    }),
    [metadata.total_items, skills]
  );

  const totalPages = Math.max(1, Math.ceil((metadata.total_items || 0) / pageSize));
  const canGoPrevious = pageIndex > 0;
  const canGoNext = Boolean(metadata.has_more) || pageIndex + 1 < totalPages;

  const handleSearchChange = useCallback((value) => {
    setSearchQuery(value);
    setPageIndex(0);
    setSelectedSkillIds(new Set());
  }, []);

  const handlePageSizeChange = useCallback((value) => {
    setPageSize(Number(value));
    setPageIndex(0);
    setSelectedSkillIds(new Set());
  }, []);

  const handlePageChange = useCallback((value) => {
    setPageIndex(value);
    setSelectedSkillIds(new Set());
  }, []);

  const handleFilterChange = useCallback((value) => {
    setStatFilter(value);
    setSelectedSkillIds(new Set());
  }, []);

  const visibleSelectableSkills = useMemo(
    () => filteredSkills.filter(canSelectSkill),
    [filteredSkills]
  );

  const selectedSkills = useMemo(
    () => skills.filter((skill) => selectedSkillIds.has(getSkillSelectionId(skill))),
    [selectedSkillIds, skills]
  );

  const selectedSkillsCount = selectedSkills.length;
  const allVisibleSelected =
    visibleSelectableSkills.length > 0 &&
    visibleSelectableSkills.every((skill) => selectedSkillIds.has(getSkillSelectionId(skill)));

  const toggleSkillSelection = useCallback((skill, checked) => {
    if (!canSelectSkill(skill)) {
      return;
    }

    const skillId = getSkillSelectionId(skill);

    setSelectedSkillIds((current) => {
      const next = new Set(current);
      if (checked) {
        next.add(skillId);
      } else {
        next.delete(skillId);
      }
      return next;
    });
  }, []);

  const clearSkillSelection = useCallback(() => {
    setSelectedSkillIds(new Set());
  }, []);

  const toggleVisibleSkillSelection = useCallback(() => {
    setSelectedSkillIds((current) => {
      const next = new Set(current);

      if (allVisibleSelected) {
        visibleSelectableSkills.forEach((skill) => next.delete(getSkillSelectionId(skill)));
        return next;
      }

      visibleSelectableSkills.forEach((skill) => next.add(getSkillSelectionId(skill)));
      return next;
    });
  }, [allVisibleSelected, visibleSelectableSkills]);

  const deleteMutation = useMutation({
    mutationFn: (skillId) => deleteSkill(skillId),
    onSuccess: () => {
      const deletedId = getSkillSelectionId(pendingDelete);
      toast.success(
        t('card.deleted', {
          name: pendingDelete?.name || t('card.untitled'),
        })
      );
      setSelectedSkillIds((current) => {
        const next = new Set(current);
        next.delete(deletedId);
        return next;
      });
      setPendingDelete(null);
      queryClient.invalidateQueries({ queryKey: [SKILLS_QUERY_KEY] });
    },
    onError: (error) => {
      toast.error(error?.response?.data?.message || error?.message || t('list.loadFailed'));
    },
  });

  const openBulkDelete = useCallback(() => {
    if (selectedSkillsCount === 0) {
      toast.warning(t('bulkDelete.noneSelected'));
      return;
    }

    setBulkDeleteOpen(true);
  }, [selectedSkillsCount, t]);

  const confirmBulkDelete = useCallback(async () => {
    const snapshot = selectedSkills.filter(canSelectSkill);

    if (snapshot.length === 0) {
      setBulkDeleteOpen(false);
      return;
    }

    setBulkDeleting(true);

    const deletedIds = [];
    let failed = 0;

    for (const skill of snapshot) {
      try {
        await deleteSkill(skill.id);
        deletedIds.push(getSkillSelectionId(skill));
      } catch {
        failed += 1;
      }
    }

    setSelectedSkillIds((current) => {
      const next = new Set(current);
      deletedIds.forEach((id) => next.delete(id));
      return next;
    });

    setBulkDeleting(false);
    setBulkDeleteOpen(false);
    queryClient.invalidateQueries({ queryKey: [SKILLS_QUERY_KEY] });

    if (failed > 0) {
      toast.warning(
        t('bulkDelete.partial', {
          deleted: deletedIds.length,
          failed,
        })
      );
      return;
    }

    toast.success(t('bulkDelete.success', { count: deletedIds.length }));
  }, [queryClient, selectedSkills, t]);

  return {
    skills,
    filteredSkills,
    counts,
    metadata,
    loading: skillsQuery.isLoading,
    fetching: skillsQuery.isFetching,
    error: skillsQuery.error,
    hasSkills: skills.length > 0,
    searchQuery,
    setSearchQuery: handleSearchChange,
    statFilter,
    setStatFilter: handleFilterChange,
    pageIndex,
    pageSize,
    pageSizeOptions: SKILL_PAGE_SIZE_OPTIONS,
    totalPages,
    canGoPrevious,
    canGoNext,
    setPageIndex: handlePageChange,
    setPageSize: handlePageSizeChange,
    bulkUpload,
    onBulkUpload: bulkUpload.openDialog,
    onCreateSkill: () => navigate('/skills/new'),
    onEditSkill: (skill) => navigate(`/skills/${skill.id}/edit`),
    pendingDelete,
    setPendingDelete,
    deleting: deleteMutation.isPending,
    confirmDelete: () => {
      if (pendingDelete?.id) {
        deleteMutation.mutate(pendingDelete.id);
      }
    },
    allVisibleSelected,
    bulkDeleteOpen,
    bulkDeleting,
    clearSkillSelection,
    confirmBulkDelete,
    openBulkDelete,
    selectedSkillIds,
    selectedSkillsCount,
    setBulkDeleteOpen,
    toggleSkillSelection,
    toggleVisibleSkillSelection,
    visibleSelectableCount: visibleSelectableSkills.length,
  };
}
