import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useParams } from 'react-router-dom';
import { AssistantRuntimeProvider } from '@assistant-ui/react';

import ChatView from '@/components/dashboard/chat-view';
import LandingView from '@/components/dashboard/landing-view';
import { useDashboardChatRuntime } from '@/hooks/useDashboardChatRuntime';
import {
  DASHBOARD_CHAT_STORAGE_KEY,
  hydrateFromStorage,
  sendDashboardMessage,
  setActiveConversation,
} from '@/redux/slices/dashboardChatSlice';
import { getDiscoveryModels, getDiscoveryTools, getVectorDatabases } from '@/services/apiService';
import {
  createConversationId,
  normalizeModelSections,
  normalizeDatabaseOptions,
  normalizeToolCategories,
} from '@/utils/dashboard-data';
import { useAuthUser } from '@/hooks/use-auth';

export default function Dashboard() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { conversationId: routeConversationId } = useParams();
  const authUser = useAuthUser();

  const [inputValue, setInputValue] = useState('');
  const [selectedModel, setSelectedModel] = useState('');
  const [selectedTool, setSelectedTool] = useState('');
  const [selectedDatabase, setSelectedDatabase] = useState('');
  const [hasHydrated, setHasHydrated] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [modelSections, setModelSections] = useState([]);
  const [isModelLoading, setIsModelLoading] = useState(true);
  const [toolCategories, setToolCategories] = useState([]);
  const [isToolLoading, setIsToolLoading] = useState(true);
  const [databaseOptions, setDatabaseOptions] = useState([]);
  const [isDatabaseLoading, setIsDatabaseLoading] = useState(true);

  const { conversations, conversationOrder, activeConversationId } = useSelector(
    (state) => state.dashboardChat
  );

  const conversation = useMemo(
    () => (routeConversationId ? conversations[routeConversationId] : null),
    [conversations, routeConversationId]
  );

  const fullName = useMemo(() => {
    if (!authUser) {
      return '';
    }

    if (typeof authUser.full_name === 'string' && authUser.full_name.trim()) {
      return authUser.full_name.trim();
    }

    const combined = [authUser.first_name, authUser.last_name].filter(Boolean).join(' ').trim();
    if (combined) {
      return combined;
    }

    if (typeof authUser.name === 'string' && authUser.name.trim()) {
      return authUser.name.trim();
    }

    if (typeof authUser.username === 'string' && authUser.username.trim()) {
      return authUser.username.trim();
    }

    return '';
  }, [authUser]);

  const isSubmitting = isSending || conversation?.status === 'loading';
  const hasConversation = Boolean(routeConversationId && conversation);

  useEffect(() => {
    let isMounted = true;

    const loadModels = async () => {
      setIsModelLoading(true);
      try {
        const response = await getDiscoveryModels();
        const sections = normalizeModelSections(response?.data?.data);

        if (!isMounted) {
          return;
        }

        setModelSections(sections);

        setSelectedModel((previous) => {
          if (sections.length === 0) {
            return '';
          }

          const selectionExists = sections.some((section) => section.models.includes(previous));

          if (selectionExists && previous) {
            return previous;
          }

          const fallbackModel = sections.find((section) => section.models.length > 0)?.models[0];
          return fallbackModel ?? '';
        });
      } catch (error) {
        if (isMounted) {
          console.error('Failed to load discovery models:', error);
          setModelSections([]);
          setSelectedModel('');
        }
      } finally {
        if (isMounted) {
          setIsModelLoading(false);
        }
      }
    };

    loadModels();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    let isMounted = true;

    const loadDatabases = async () => {
      setIsDatabaseLoading(true);

      try {
        const response = await getVectorDatabases();
        const options = normalizeDatabaseOptions(response?.data?.data);

        if (!isMounted) {
          return;
        }

        setDatabaseOptions(options);
        setSelectedDatabase((previous) => {
          if (!previous) {
            return '';
          }

          const exists = options.some((option) => option.id === previous);
          return exists ? previous : '';
        });
      } catch (error) {
        if (isMounted) {
          console.error('Failed to load vector databases:', error);
          setDatabaseOptions([]);
          setSelectedDatabase('');
        }
      } finally {
        if (isMounted) {
          setIsDatabaseLoading(false);
        }
      }
    };

    loadDatabases();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    let isMounted = true;

    const loadTools = async () => {
      setIsToolLoading(true);

      try {
        const response = await getDiscoveryTools();
        const categories = normalizeToolCategories(response?.data?.data);

        if (!isMounted) {
          return;
        }

        setToolCategories(categories);
        setSelectedTool((previous) => {
          if (!previous) {
            return '';
          }

          const selectionExists = categories.some((category) =>
            category.tools.some((tool) => tool.value === previous)
          );

          return selectionExists ? previous : '';
        });
      } catch (error) {
        if (isMounted) {
          console.error('Failed to load discovery tools:', error);
          setToolCategories([]);
          setSelectedTool('');
        }
      } finally {
        if (isMounted) {
          setIsToolLoading(false);
        }
      }
    };

    loadTools();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || hasHydrated) {
      return;
    }

    try {
      const stored = window.localStorage.getItem(DASHBOARD_CHAT_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        dispatch(hydrateFromStorage(parsed));
      } else {
        dispatch(hydrateFromStorage(undefined));
      }
    } catch (error) {
      if (typeof globalThis !== 'undefined' && globalThis.console?.error) {
        globalThis.console.error('Failed to restore dashboard chat state:', error);
      }
      dispatch(hydrateFromStorage(undefined));
    } finally {
      setHasHydrated(true);
    }
  }, [dispatch, hasHydrated]);

  useEffect(() => {
    if (!hasHydrated || typeof window === 'undefined') {
      return;
    }

    const payload = JSON.stringify({
      conversations,
      conversationOrder,
      activeConversationId,
    });

    window.localStorage.setItem(DASHBOARD_CHAT_STORAGE_KEY, payload);
  }, [conversations, conversationOrder, activeConversationId, hasHydrated]);

  useEffect(() => {
    if (!hasHydrated) {
      return;
    }

    if (routeConversationId) {
      if (!conversations[routeConversationId]) {
        navigate('/dashboard', { replace: true });
        return;
      }
      dispatch(setActiveConversation(routeConversationId));
    } else {
      dispatch(setActiveConversation(null));
    }
  }, [routeConversationId, conversations, dispatch, navigate, hasHydrated]);

  const handleInputChange = useCallback((event) => {
    setInputValue(event.target.value);
  }, []);

  const sendMessage = useCallback(
    async (text) => {
      const trimmed = typeof text === 'string' ? text.trim() : '';
      if (!trimmed || isSending) {
        return;
      }

      const targetConversationId = routeConversationId ?? createConversationId();

      if (!routeConversationId) {
        navigate(`/dashboard/${targetConversationId}`, { replace: false });
      }

      const provider =
        modelSections.find((section) => section.models.includes(selectedModel))?.provider ??
        modelSections[0]?.provider ??
        '';

      let resolvedToolCategories = [];
      let resolvedAllowedTools = [];

      if (selectedTool) {
        const matchingCategory = toolCategories.find((category) =>
          category.tools.some((tool) => tool.value === selectedTool)
        );

        if (matchingCategory) {
          resolvedToolCategories = [matchingCategory.category];
          resolvedAllowedTools = [selectedTool];
        }
      }

      setIsSending(true);
      try {
        await dispatch(
          sendDashboardMessage({
            conversationId: targetConversationId,
            message: trimmed,
            provider,
            model: selectedModel,
            databaseId: selectedDatabase || '',
            toolCategories: resolvedToolCategories,
            allowedTools: resolvedAllowedTools,
          })
        );
      } finally {
        setIsSending(false);
      }
    },
    [
      dispatch,
      isSending,
      navigate,
      routeConversationId,
      modelSections,
      selectedModel,
      selectedDatabase,
      selectedTool,
      toolCategories,
    ]
  );

  const handleSend = useCallback(
    async (event) => {
      if (event) {
        event.preventDefault();
      }
      const trimmed = inputValue.trim();
      if (!trimmed) return;
      setInputValue('');
      await sendMessage(trimmed);
    },
    [inputValue, sendMessage]
  );

  const handleComposerKeyDown = useCallback(
    (event) => {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        handleSend(event);
      }
    },
    [handleSend]
  );

  const runtime = useDashboardChatRuntime({
    conversation,
    onSend: sendMessage,
    isDisabled: isSubmitting,
  });

  if (!hasConversation) {
    return (
      <LandingView
        inputValue={inputValue}
        onInputChange={handleInputChange}
        onSubmit={handleSend}
        onKeyDown={handleComposerKeyDown}
        isSubmitting={isSubmitting}
        selectedModel={selectedModel}
        onSelectModel={setSelectedModel}
        modelSections={modelSections}
        isModelLoading={isModelLoading}
        selectedTool={selectedTool}
        onSelectTool={setSelectedTool}
        toolCategories={toolCategories}
        isToolLoading={isToolLoading}
        selectedDatabase={selectedDatabase}
        onSelectDatabase={setSelectedDatabase}
        databaseOptions={databaseOptions}
        isDatabaseLoading={isDatabaseLoading}
        fullName={fullName}
      />
    );
  }

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <ChatView
        conversation={conversation}
        selectedModel={selectedModel}
        onSelectModel={setSelectedModel}
        modelSections={modelSections}
        isModelLoading={isModelLoading}
        selectedTool={selectedTool}
        onSelectTool={setSelectedTool}
        toolCategories={toolCategories}
        isToolLoading={isToolLoading}
        selectedDatabase={selectedDatabase}
        onSelectDatabase={setSelectedDatabase}
        databaseOptions={databaseOptions}
        isDatabaseLoading={isDatabaseLoading}
      />
    </AssistantRuntimeProvider>
  );
}
