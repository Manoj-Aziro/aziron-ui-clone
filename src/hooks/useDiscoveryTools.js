import { useEffect, useState } from 'react';
import { getDiscoveryTools } from '@/services/apiService';
import { normalizeToolCategories } from '@/utils/dashboard-data';

export function useDiscoveryTools() {
  const [toolCategories, setToolCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let isMounted = true;

    async function fetchTools() {
      setIsLoading(true);
      setError(null);
      try {
        const response = await getDiscoveryTools();
        const categories = normalizeToolCategories(response?.data?.data);
        if (isMounted) {
          setToolCategories(categories);
        }
      } catch (err) {
        if (isMounted) {
          setError(err?.message || 'Unable to load tools');
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    fetchTools();

    return () => {
      isMounted = false;
    };
  }, []);

  return { toolCategories, isLoading, error };
}
