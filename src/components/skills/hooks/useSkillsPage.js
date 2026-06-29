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

export function useSkillsPage() {
  const { t } = useTranslation('skills');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [statFilter, setStatFilter] = useState(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(DEFAULT_SKILL_PAGE_SIZE);
  const [pendingDelete, setPendingDelete] = useState(null);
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
  }, []);

  const handlePageSizeChange = useCallback((value) => {
    setPageSize(Number(value));
    setPageIndex(0);
  }, []);

  const deleteMutation = useMutation({
    mutationFn: (skillId) => deleteSkill(skillId),
    onSuccess: () => {
      toast.success(
        t('card.deleted', {
          name: pendingDelete?.name || t('card.untitled'),
        })
      );
      setPendingDelete(null);
      queryClient.invalidateQueries({ queryKey: [SKILLS_QUERY_KEY] });
    },
    onError: (error) => {
      toast.error(error?.response?.data?.message || error?.message || t('list.loadFailed'));
    },
  });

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
    setStatFilter,
    pageIndex,
    pageSize,
    pageSizeOptions: SKILL_PAGE_SIZE_OPTIONS,
    totalPages,
    canGoPrevious,
    canGoNext,
    setPageIndex,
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
  };
}
