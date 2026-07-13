import { useEffect, useState } from 'react';
import { getAgents } from '@/services/apiService';
import downloadIcon from '@/assets/png/download.png';
import uploadIcon from '@/assets/png/upload.png';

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
        if (isMounted) {
          setAgents(data);
        }
      } catch (err) {
        if (isMounted) {
          setError(err?.message || 'Unable to load agents');
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    fetchAgents();

    return () => {
      isMounted = false;
    };
  }, []);

  return { agents, isLoading, error };
}
