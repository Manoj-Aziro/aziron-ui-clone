import { useEffect, useState } from 'react';
import { getVectorDatabases } from '@/services/apiService';

export function useKnowledgeHub() {
  const [knowledgeHub, setKnowledgeHub] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let isMounted = true;

    async function fetchKnowledgeHub() {
      setIsLoading(true);
      setError(null);
      try {
        const response = await getVectorDatabases();
        const payload = response?.data;
        const data = Array.isArray(payload?.data)
          ? payload.data
          : Array.isArray(payload)
            ? payload
            : [];
        if (isMounted) {
          setKnowledgeHub(data);
        }
      } catch (err) {
        if (isMounted) {
          setError(err?.message || 'Unable to load knowledge hub');
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    fetchKnowledgeHub();

    return () => {
      isMounted = false;
    };
  }, []);

  return { knowledgeHub, isLoading, error };
}
