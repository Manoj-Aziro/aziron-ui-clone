import { useQuery } from '@tanstack/react-query';

import { listSkills } from '@/services/apiService';
import { normalizeMarketplaceSkillsResponse } from '../utils/skillNormalizers';

const MARKETPLACE_SKILLS_QUERY_KEY = 'marketplace-skills';
const MARKETPLACE_SKILLS_LIMIT = 100;

export function useMarketplaceSkills({ q = '', enabled = true } = {}) {
  const query = useQuery({
    queryKey: [MARKETPLACE_SKILLS_QUERY_KEY, { q }],
    queryFn: () => listSkills({ q, limit: MARKETPLACE_SKILLS_LIMIT, offset: 0 }),
    enabled,
    select: normalizeMarketplaceSkillsResponse,
    staleTime: 30_000,
  });

  return {
    skills: query.data ?? [],
    loading: query.isLoading,
    error: query.error,
  };
}
