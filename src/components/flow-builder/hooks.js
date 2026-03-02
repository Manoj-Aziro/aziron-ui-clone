import { useState, useEffect, useCallback } from 'react';
import { getAgents, getDiscoveryTools, getVaults, getVectorDatabases } from '@/services/apiService';
import { normalizeToolCategories } from '@/utils/dashboard-data';
import downloadIcon from '@/assets/png/download.png';
import uploadIcon from '@/assets/png/upload.png';

/**
 * Custom hook to fetch and manage agents data
 * @returns {Object} - { agents, isLoading, error }
 */
export function useAgents() {
  const [agents, setAgents] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let isMounted = true;

    async function fetchAgents() {
      setIsLoading(true);
      setError(null);
      try {
        const response = await getAgents();
        let data = Array.isArray(response?.data) ? response.data : [];

        // Add mock Input/Output nodes
        const mockNodes = [
          {
            id: 'mock-input',
            name: 'Input',
            description: 'Mock input node',
            nodeType: 'input',
            avatar: 'input-icon',
            agentAvatar: {
              type: 'icon',
              icon: downloadIcon,
              alt: 'Input',
            },
          },
          {
            id: 'mock-output',
            name: 'Output',
            description: 'Mock output node',
            nodeType: 'output',
            avatar: 'output-icon',
            agentAvatar: {
              type: 'icon',
              icon: uploadIcon,
              alt: 'Output',
            },
          },
        ];

        data = [...mockNodes, ...data];
        if (isMounted) setAgents(data);
      } catch (err) {
        if (isMounted) setError(err?.message || 'Unable to load agents');
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    fetchAgents();

    return () => {
      isMounted = false;
    };
  }, []);

  return { agents, isLoading, error };
}

/**
 * Custom hook to fetch and manage discovery tools data
 * @returns {Object} - { toolCategories, isLoading, error }
 */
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
        if (isMounted) setToolCategories(categories);
      } catch (err) {
        if (isMounted) setError(err?.message || 'Unable to load tools');
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    fetchTools();

    return () => {
      isMounted = false;
    };
  }, []);

  return { toolCategories, isLoading, error };
}

/**
 * Custom hook to fetch and manage vaults data
 * @returns {Object} - { vaults, isLoading, error }
 */
export function useVaults() {
  const [vaults, setVaults] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchVaults = useCallback(async (isMounted = { current: true }) => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await getVaults();
      const data = response?.data?.data?.env_variables || [];
      if (isMounted.current) setVaults(Array.isArray(data) ? data : []);
    } catch (err) {
      if (isMounted.current) setError(err?.message || 'Unable to load vaults');
    } finally {
      if (isMounted.current) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const isMounted = { current: true };
    fetchVaults(isMounted);
    return () => {
      isMounted.current = false;
    };
  }, [fetchVaults]);

  return { vaults, isLoading, error, refetch: fetchVaults };
}

/**
 * Custom hook to fetch and manage knowledgeHub (vector databases) data
 * @returns {Object} - { knowledgeHub, isLoading, error }
 */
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
        if (isMounted) setKnowledgeHub(data);
      } catch (err) {
        if (isMounted) setError(err?.message || 'Unable to load knowledge hub');
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    fetchKnowledgeHub();

    return () => {
      isMounted = false;
    };
  }, []);

  return { knowledgeHub, isLoading, error };
}
