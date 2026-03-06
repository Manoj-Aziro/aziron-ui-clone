import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';

import ChatView from '@/components/dashboard/chat-view';
import LandingView from '@/components/dashboard/landing-view';
import {
  DASHBOARD_CHAT_STORAGE_KEY,
  hydrateFromStorage,
  sendDashboardMessage,
  setActiveConversation,
  setEditingMessage,
  cancelEditMessage,
  editUserMessage,
  deleteMessagesAfter,
} from '@/redux/slices/dashboardChatSlice';
import { getDiscoveryModels, getDiscoveryTools, getVectorDatabases } from '@/services/apiService';
import {
  createConversationId,
  normalizeModelSections,
  normalizeDatabaseOptions,
  normalizeToolCategories,
} from '@/utils/dashboard-data';
import { useAuthUser } from '@/hooks/use-auth';
import { useVaults } from '@/components/flow-builder/hooks';

const DASHBOARD_PERSIST_DEBOUNCE_MS = 400;

export default function Dashboard() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { conversationId: routeConversationId } = useParams();
  const authUser = useAuthUser();
  const { vaults: vaultVariables, refetch: refetchVaults } = useVaults();

  const [inputValue, setInputValue] = useState('');
  const [selectedModel, setSelectedModel] = useState('');
  const [selectedTool, setSelectedTool] = useState('');
  const [selectedDatabase, setSelectedDatabase] = useState('');
  const [hasHydrated, setHasHydrated] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [optimisticVaults, setOptimisticVaults] = useState([]);
  const [modelSections, setModelSections] = useState([]);
  const [isModelLoading, setIsModelLoading] = useState(true);
  const [toolCategories, setToolCategories] = useState([]);
  const [isToolLoading, setIsToolLoading] = useState(true);
  const [databaseOptions, setDatabaseOptions] = useState([]);
  const [isDatabaseLoading, setIsDatabaseLoading] = useState(true);
  const latestPersistStateRef = useRef({
    conversations: {},
    conversationOrder: [],
    activeConversationId: null,
  });
  const lastPersistedPayloadRef = useRef('');
  const persistTimeoutRef = useRef(null);
  const persistIdleCallbackRef = useRef(null);

  const { conversations, conversationOrder, activeConversationId } = useSelector(
    (state) => state.dashboardChat
  );

  const conversation = useMemo(
    () => (routeConversationId ? conversations[routeConversationId] : null),
    [conversations, routeConversationId]
  );

  const editingMessageId = conversation?.editingMessageId ?? null;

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

  // Merge actual vaults with optimistic vaults for immediate availability
  const allVaults = useMemo(() => {
    const actualVaults = vaultVariables || [];
    if (!optimisticVaults.length) return actualVaults;

    // Filter out optimistic vaults that now exist in actualVaults
    const actualKeys = new Set(actualVaults.map((v) => v.key));
    const uniqueOptimistic = optimisticVaults.filter((v) => !actualKeys.has(v.key));

    return [...actualVaults, ...uniqueOptimistic];
  }, [vaultVariables, optimisticVaults]);

  // Clean up optimistic vaults after refetch completes
  useEffect(() => {
    if (optimisticVaults.length && vaultVariables) {
      const actualKeys = new Set(vaultVariables.map((v) => v.key));
      const stillOptimistic = optimisticVaults.filter((v) => !actualKeys.has(v.key));

      if (stillOptimistic.length !== optimisticVaults.length) {
        setOptimisticVaults(stillOptimistic);
      }
    }
  }, [vaultVariables, optimisticVaults]);

  // Handle vault creation with optimistic updates
  const handleVaultCreated = useCallback(
    (newVault) => {
      // Add to optimistic list immediately
      setOptimisticVaults((prev) => {
        // Avoid duplicates
        if (prev.some((v) => v.key === newVault.key)) {
          return prev;
        }
        return [...prev, newVault];
      });

      // Trigger refetch in background
      refetchVaults();
    },
    [refetchVaults]
  );

  const isSubmitting = isSending || conversation?.status === 'loading';
  const hasConversation = Boolean(routeConversationId && conversation);

  const clearPendingPersist = useCallback(() => {
    if (typeof window === 'undefined') {
      return;
    }

    if (persistTimeoutRef.current !== null) {
      window.clearTimeout(persistTimeoutRef.current);
      persistTimeoutRef.current = null;
    }

    if (
      persistIdleCallbackRef.current !== null &&
      typeof window.cancelIdleCallback === 'function'
    ) {
      window.cancelIdleCallback(persistIdleCallbackRef.current);
    }
    persistIdleCallbackRef.current = null;
  }, []);

  const persistDashboardStateNow = useCallback(() => {
    if (typeof window === 'undefined' || !hasHydrated) {
      return;
    }

    try {
      const payload = JSON.stringify(latestPersistStateRef.current);
      if (payload === lastPersistedPayloadRef.current) {
        return;
      }

      window.localStorage.setItem(DASHBOARD_CHAT_STORAGE_KEY, payload);
      lastPersistedPayloadRef.current = payload;
    } catch (error) {
      if (typeof globalThis !== 'undefined' && globalThis.console?.error) {
        globalThis.console.error('Failed to persist dashboard chat state:', error);
      }
    }
  }, [hasHydrated]);

  const scheduleDashboardPersist = useCallback(() => {
    if (typeof window === 'undefined' || !hasHydrated) {
      return;
    }

    clearPendingPersist();

    persistTimeoutRef.current = window.setTimeout(() => {
      persistTimeoutRef.current = null;

      const runPersist = () => {
        persistIdleCallbackRef.current = null;
        persistDashboardStateNow();
      };

      if (typeof window.requestIdleCallback === 'function') {
        persistIdleCallbackRef.current = window.requestIdleCallback(runPersist, {
          timeout: 1000,
        });
      } else {
        runPersist();
      }
    }, DASHBOARD_PERSIST_DEBOUNCE_MS);
  }, [clearPendingPersist, hasHydrated, persistDashboardStateNow]);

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
        lastPersistedPayloadRef.current = stored;
        const parsed = JSON.parse(stored);
        dispatch(hydrateFromStorage(parsed));
      } else {
        lastPersistedPayloadRef.current = '';
        dispatch(hydrateFromStorage(undefined));
      }
    } catch (error) {
      if (typeof globalThis !== 'undefined' && globalThis.console?.error) {
        globalThis.console.error('Failed to restore dashboard chat state:', error);
      }
      lastPersistedPayloadRef.current = '';
      dispatch(hydrateFromStorage(undefined));
    } finally {
      setHasHydrated(true);
    }
  }, [dispatch, hasHydrated]);

  useEffect(() => {
    if (typeof window === 'undefined' || !hasHydrated) {
      return;
    }

    latestPersistStateRef.current = {
      conversations,
      conversationOrder,
      activeConversationId,
    };

    scheduleDashboardPersist();
  }, [
    conversations,
    conversationOrder,
    activeConversationId,
    hasHydrated,
    scheduleDashboardPersist,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined' || !hasHydrated) {
      return;
    }

    const flushPersist = () => {
      clearPendingPersist();
      persistDashboardStateNow();
    };

    window.addEventListener('pagehide', flushPersist);
    window.addEventListener('beforeunload', flushPersist);

    return () => {
      window.removeEventListener('pagehide', flushPersist);
      window.removeEventListener('beforeunload', flushPersist);
      flushPersist();
    };
  }, [clearPendingPersist, hasHydrated, persistDashboardStateNow]);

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
    // Store display format (with /variable) for UI consistency
    setInputValue(event.target.value);
  }, []);

  const handleSend = useCallback(
    async (eventOrMessage) => {
      // Handle both event objects and direct message strings
      let messageToSend = inputValue;

      if (typeof eventOrMessage === 'string') {
        // Called with a message string directly (e.g., from resend)
        messageToSend = eventOrMessage;
      } else if (eventOrMessage?.preventDefault) {
        // Called with an event object
        eventOrMessage.preventDefault();
      }

      const trimmed = messageToSend.trim();
      if (!trimmed || isSending) {
        return;
      }

      setInputValue('');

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
            vaultKeys: allVaults?.map((v) => v.key) || [],
          })
        );
      } finally {
        setIsSending(false);
      }
    },
    [
      dispatch,
      inputValue,
      isSending,
      navigate,
      routeConversationId,
      modelSections,
      selectedModel,
      selectedDatabase,
      selectedTool,
      toolCategories,
      allVaults,
    ]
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

  // Message action handlers for Dashboard chat
  const handleEditMessage = useCallback(
    (message) => {
      if (!routeConversationId || !message?.id) return;

      // Set the message as being edited
      dispatch(setEditingMessage({ conversationId: routeConversationId, messageId: message.id }));
    },
    [routeConversationId, dispatch]
  );

  const handleSaveEdit = useCallback(
    (message, newContent) => {
      if (!routeConversationId || !message?.id) return;

      // Save the edited message
      dispatch(
        editUserMessage({ conversationId: routeConversationId, messageId: message.id, newContent })
      );
      toast.success('Message updated');
    },
    [routeConversationId, dispatch]
  );

  const handleCancelEdit = useCallback(() => {
    if (!routeConversationId) return;

    // Cancel editing
    dispatch(cancelEditMessage({ conversationId: routeConversationId }));
  }, [routeConversationId, dispatch]);

  const handleResendMessage = useCallback(
    async (message, newContent) => {
      if (!routeConversationId || !message?.id) return;

      // Update the message content
      dispatch(
        editUserMessage({ conversationId: routeConversationId, messageId: message.id, newContent })
      );

      // Delete all messages after this one
      dispatch(deleteMessagesAfter({ conversationId: routeConversationId, messageId: message.id }));

      // Resend the edited message
      handleSend(newContent);
    },
    [routeConversationId, dispatch, handleSend]
  );

  const handleRetryMessage = useCallback(
    (message) => {
      if (!conversation || !routeConversationId) return;

      const messageIndex = conversation.messages.findIndex((m) => m.id === message.id);
      if (messageIndex > 0) {
        const previousMessage = conversation.messages[messageIndex - 1];
        if (previousMessage.role === 'user') {
          const content = previousMessage.content || previousMessage.data || '';

          // Delete all messages after the user message (including the failed agent response)
          dispatch(
            deleteMessagesAfter({
              conversationId: routeConversationId,
              messageId: previousMessage.id,
            })
          );

          // Resend the previous user message
          handleSend(content);
          toast.info('Retrying message...');
        }
      }
    },
    [conversation, routeConversationId, dispatch, handleSend]
  );

  const handleShareMessage = useCallback(() => {
    toast.success('Share functionality coming soon!');
  }, []);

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
        vaultVariables={allVaults}
        onVaultCreated={handleVaultCreated}
      />
    );
  }

  return (
    <ChatView
      conversation={conversation}
      inputValue={inputValue}
      onInputChange={handleInputChange}
      onSubmit={handleSend}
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
      vaultVariables={allVaults}
      onVaultCreated={handleVaultCreated}
      onEditMessage={handleEditMessage}
      onRetryMessage={handleRetryMessage}
      onShareMessage={handleShareMessage}
      editingMessageId={editingMessageId}
      onSaveEdit={handleSaveEdit}
      onCancelEdit={handleCancelEdit}
      onResendMessage={handleResendMessage}
    />
  );
}
