import { useQuery } from '@tanstack/react-query';

import { listSkills } from '@/services/apiService';
import { normalizeMarketplaceSkillsResponse } from '../utils/skillNormalizers';

const MARKETPLACE_SKILLS_QUERY_KEY = 'marketplace-skills';
const MARKETPLACE_SKILLS_LIMIT = 100;

function selectSkills(response) {
  const skills = normalizeMarketplaceSkillsResponse(response);
  const data = response?.data ?? response;
  const total = Number(data?.total);
  // `total` lets the facet rail render honest `N+` counts when the loaded page
  // (capped at MARKETPLACE_SKILLS_LIMIT) is only a slice of the catalog.
  return { skills, total: Number.isFinite(total) ? total : skills.length };
}

export function useMarketplaceSkills({ q = '', sort = '', enabled = true } = {}) {
  const query = useQuery({
    queryKey: [MARKETPLACE_SKILLS_QUERY_KEY, { q, sort }],
    queryFn: () => listSkills({ q, sort, limit: MARKETPLACE_SKILLS_LIMIT, offset: 0 }),
    enabled,
    select: selectSkills,
    staleTime: 30_000,
  });

  return {
    skills: query.data?.skills ?? [],
    total: query.data?.total ?? 0,
    loading: query.isLoading,
    error: query.error,
  };
}
