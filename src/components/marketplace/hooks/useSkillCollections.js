import { useQuery } from '@tanstack/react-query';

import { listSkillCollections } from '@/services/apiService';

const COLLECTIONS_QUERY_KEY = 'skill-collections';

function normalize(response) {
  const data = response?.data ?? response;
  const items = Array.isArray(data?.collections) ? data.collections : [];
  return items.map((c) => ({
    id: c.id,
    slug: c.slug,
    name: c.name,
    description: c.description ?? '',
    icon: c.icon ?? '',
    role: c.role ?? '',
    category: c.category ?? '',
  }));
}

export function useSkillCollections({ enabled = true } = {}) {
  const query = useQuery({
    queryKey: [COLLECTIONS_QUERY_KEY],
    queryFn: listSkillCollections,
    enabled,
    select: normalize,
    staleTime: 5 * 60_000,
  });
  return { collections: query.data ?? [], loading: query.isLoading };
}
