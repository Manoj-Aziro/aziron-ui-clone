import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';

import ChatView from '@/components/dashboard/chat-view';
import LandingView from '@/components/dashboard/landing-view';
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
import { useVaults } from '@/hooks/useVaults';
import { useVoiceDashboard } from '@/hooks/use-voice-dashboard';
import { useWakeWord } from '@/hooks/use-wake-word';

const DASHBOARD_PERSIST_DEBOUNCE_MS = 400;

export default function Dashboard() {
  const { t } = useTranslation('dashboard');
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
  const activeRequestRef = useRef(null);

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

    const loadDiscoveryData = async () => {
      const [modelsResult, databasesResult, toolsResult] = await Promise.allSettled([
        getDiscoveryModels(),
        getVectorDatabases(),
        getDiscoveryTools(),
      ]);

      if (!isMounted) return;

      if (modelsResult.status === 'fulfilled') {
        const sections = normalizeModelSections(modelsResult.value?.data?.data);
        setModelSections(sections);
        setSelectedModel((previous) => {
          if (sections.length === 0) return '';
          const selectionExists = sections.some((section) => section.models.includes(previous));
          if (selectionExists && previous) return previous;
          return sections.find((section) => section.models.length > 0)?.models[0] ?? '';
        });
      } else {
        console.error('Failed to load discovery models:', modelsResult.reason);
        setModelSections([]);
        setSelectedModel('');
      }
      setIsModelLoading(false);

      if (databasesResult.status === 'fulfilled') {
        const options = normalizeDatabaseOptions(databasesResult.value?.data?.data);
        setDatabaseOptions(options);
        setSelectedDatabase((previous) => {
          if (!previous) return '';
          return options.some((option) => option.id === previous) ? previous : '';
        });
      } else {
        console.error('Failed to load vector databases:', databasesResult.reason);
        setDatabaseOptions([]);
        setSelectedDatabase('');
      }
      setIsDatabaseLoading(false);

      if (toolsResult.status === 'fulfilled') {
        const categories = normalizeToolCategories(toolsResult.value?.data?.data);
        setToolCategories(categories);
        setSelectedTool((previous) => {
          if (!previous) return '';
          const selectionExists = categories.some((category) =>
            category.tools.some((tool) => tool.value === previous)
          );
          return selectionExists ? previous : '';
        });
      } else {
        console.error('Failed to load discovery tools:', toolsResult.reason);
        setToolCategories([]);
        setSelectedTool('');
      }
      setIsToolLoading(false);
    };

    loadDiscoveryData();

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

  // Clear input value when navigating between conversations or back to landing
  useEffect(() => {
    setInputValue('');
  }, [routeConversationId]);

  const handleInputChange = useCallback((event) => {
    // Store display format (with /variable) for UI consistency
    setInputValue(event.target.value);
  }, []);

  const handleStopMessage = useCallback(() => {
    if (activeRequestRef.current) {
      activeRequestRef.current.abort();
      activeRequestRef.current = null;
    }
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
        const request = dispatch(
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
        activeRequestRef.current = request;
        await request;
        activeRequestRef.current = null;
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

  // Live voice conversation — WebRTC + Realtime voice for the personal assistant
  const voice = useVoiceDashboard({
    conversationId: routeConversationId ?? null,
    onSend: handleSend,
  });

  // Surface voice hook errors to the user via toast
  useEffect(() => {
    if (voice?.error) {
      try {
        toast.error(voice.error);
      } catch {
        // ignore
      }
    }
  }, [voice?.error]);

  // "Hey Aziron" wake word — activates voice session hands-free.
  useWakeWord({
    onDetected: voice.activateVoice,
    // Do NOT start wake-word listening automatically on page load —
    // this prevents immediate mic permission prompts. Wake-word should
    // be enabled explicitly by the user in settings or when they enable
    // an always-listen feature. For now keep it disabled by default.
    disabled: true,
    onRivalDetected: (name, fullText) => {
      const rival = name.charAt(0).toUpperCase() + name.slice(1);

      // Extract actual query by stripping wake prefix + rival name
      const query = fullText
        .replace(/^(hey|hi|ok|okay)\s+/i, '')
        .replace(new RegExp(name, 'gi'), '')
        .trim();

      // Activate voice session so the response gets spoken aloud via Realtime
      voice.activateVoice();

      // Send with separate display vs backend message:
      // - UI shows only the clean query
      // - Backend gets system context so it responds sarcastically then answers
      const backendPrompt = query
        ? `[The user accidentally called "${rival}" instead of you. Open with a short sarcastic quip about that, then answer:] ${query}`
        : `The user just called "${rival}" instead of you. Give them a short snarky roast about it.`;
      const displayText = query || `Hey ${rival}... I mean, Aziron`;

      const targetConversationId = routeConversationId ?? createConversationId();
      if (!routeConversationId) navigate(`/dashboard/${targetConversationId}`, { replace: false });

      const provider =
        modelSections.find((s) => s.models.includes(selectedModel))?.provider ??
        modelSections[0]?.provider ??
        '';

      dispatch(
        sendDashboardMessage({
          conversationId: targetConversationId,
          message: backendPrompt,
          displayMessage: displayText,
          provider,
          model: selectedModel,
          vaultKeys: allVaults?.map((v) => v.key) || [],
        })
      );
    },
  });

  // Message action handlers for Dashboard chat
  const handleEditMessage = useCallback((message) => {
    if (!message?.id) return;

    // Get the message content
    const content = message.content || message.data || '';

    // Paste the content into the input as a new message
    setInputValue(content);
  }, []);

  // Note: handleSaveEdit removed - edit now pastes to input instead of inline editing

  // Note: handleCancelEdit removed - edit now pastes to input instead of inline editing
  const handleRetryMessage = useCallback(
    (message) => {
      if (!conversation || !routeConversationId) return;

      const messageIndex = conversation.messages.findIndex((m) => m.id === message.id);
      if (messageIndex > 0) {
        const previousMessage = conversation.messages[messageIndex - 1];
        if (previousMessage.role === 'user') {
          const content = previousMessage.content || previousMessage.data || '';

          // Get original configuration from the assistant message metadata
          const originalMetadata = message.metadata || {};
          const originalProvider = originalMetadata.provider;
          const originalModel = originalMetadata.model;
          const originalDatabaseId = originalMetadata.databaseId || '';
          const originalToolCategories = originalMetadata.toolCategories || [];
          const originalAllowedTools = originalMetadata.allowedTools || [];
          const originalVaultKeys = allVaults?.map((v) => v.key) || [];

          // Send the previous user message with original configuration
          setIsSending(true);
          dispatch(
            sendDashboardMessage({
              conversationId: routeConversationId,
              message: content,
              provider: originalProvider,
              model: originalModel,
              databaseId: originalDatabaseId,
              toolCategories: originalToolCategories,
              allowedTools: originalAllowedTools,
              vaultKeys: originalVaultKeys,
            })
          ).finally(() => {
            setIsSending(false);
          });

          toast.info(t('retryingMessage'));
        }
      }
    },
    [conversation, routeConversationId, dispatch, allVaults, t]
  );

  const handleShareMessage = useCallback(() => {
    toast.success(t('shareFunctionalityComingSoon'));
  }, [t]);

  if (!hasConversation) {
    return (
      <LandingView
        inputValue={inputValue}
        onInputChange={handleInputChange}
        onSubmit={handleSend}
        onKeyDown={handleComposerKeyDown}
        isSubmitting={isSubmitting}
        onStopMessage={handleStopMessage}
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
        isVoiceActive={voice.isVoiceActive}
        onVoiceActivate={voice.activateVoice}
        onVoiceDeactivate={voice.deactivateVoice}
        isVoiceListening={voice.isListening}
        isVoiceSpeaking={voice.isSpeaking}
        voiceTranscript={voice.transcript}
        voiceInterimTranscript={voice.interimTranscript}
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
      onStopMessage={handleStopMessage}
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
      isVoiceActive={voice.isVoiceActive}
      onVoiceActivate={voice.activateVoice}
      onVoiceDeactivate={voice.deactivateVoice}
      isVoiceListening={voice.isListening}
      isVoiceSpeaking={voice.isSpeaking}
      voiceTranscript={voice.transcript}
      voiceInterimTranscript={voice.interimTranscript}
    />
  );
}
