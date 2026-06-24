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
import {
  getDiscoveryModels,
  getDiscoveryTools,
  getVectorDatabases,
  getVectorDatabaseCollections,
  getAgents,
} from '@/services/apiService';
import {
  createConversationId,
  normalizeModelSections,
  normalizeDatabaseOptions,
  normalizeToolCategories,
} from '@/utils/dashboard-data';
import {
  composeEnhancePayload,
  databasePart,
  modelPart,
  webSearchPart,
} from '@/lib/promptEnhancement';
import { useAuthUser } from '@/hooks/use-auth';
import { useVaults } from '@/hooks/useVaults';
import { useVoiceDashboard } from '@/hooks/use-voice-dashboard';
import { downloadConversation } from '@/utils/conversation-download-util';

const DASHBOARD_PERSIST_DEBOUNCE_MS = 400;

function resolveSelectedModel(previous, sections) {
  if (sections.length === 0) return '';
  const selectionExists = sections.some((section) => section.models.includes(previous));
  if (selectionExists && previous) return previous;
  return sections.find((section) => section.models.length > 0)?.models[0] ?? '';
}

function resolveSelectedDatabase(previous, options) {
  if (!previous) return { selectedDatabase: '', collectionsStillValid: true };
  const stillValid = options.some((option) => option.id === previous);
  return { selectedDatabase: stillValid ? previous : '', collectionsStillValid: stillValid };
}

function resolveSelectedTool(previous, categories) {
  if (!previous) return '';
  const selectionExists = categories.some((category) =>
    category.tools.some((tool) => tool.value === previous)
  );
  return selectionExists ? previous : '';
}

const normalizeAgentPickerOptions = (value) => {
  const rawAgents =
    value?.data?.data ?? value?.data?.agents ?? value?.data ?? value?.agents ?? value ?? [];

  if (!Array.isArray(rawAgents)) {
    return [];
  }

  return rawAgents
    .map((agent) => {
      const id = agent?.id ?? agent?.agent_id ?? agent?.uuid;
      const name = agent?.name ?? agent?.title ?? agent?.display_name ?? agent?.displayName;

      if (!id || !name) {
        return null;
      }

      return {
        ...agent,
        id: String(id),
        name: String(name),
        description: agent?.description ?? agent?.summary ?? '',
        status: agent?.status ?? '',
        provider: agent?.provider ?? '',
        model: agent?.model ?? '',
      };
    })
    .filter((agent) => agent && agent.isFlow !== true && !String(agent.id).startsWith('mock-'));
};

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
  const [webSearchEnabled, setWebSearchEnabled] = useState(false);
  const [selectedDatabaseCollections, setSelectedDatabaseCollections] = useState([]);
  const [hasHydrated, setHasHydrated] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [optimisticVaults, setOptimisticVaults] = useState([]);
  const [modelSections, setModelSections] = useState([]);
  const [isModelLoading, setIsModelLoading] = useState(true);
  const [toolCategories, setToolCategories] = useState([]);
  const [isToolLoading, setIsToolLoading] = useState(true);
  const [databaseOptions, setDatabaseOptions] = useState([]);
  const [isDatabaseLoading, setIsDatabaseLoading] = useState(true);
  const [agentOptions, setAgentOptions] = useState([]);
  const [isAgentLoading, setIsAgentLoading] = useState(true);
  const [attachedAgent, setAttachedAgent] = useState(null);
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
      const [modelsResult, databasesResult, toolsResult, agentsResult] = await Promise.allSettled([
        getDiscoveryModels(),
        getVectorDatabases(),
        getDiscoveryTools(),
        getAgents(),
      ]);

      if (!isMounted) return;

      if (modelsResult.status === 'fulfilled') {
        const sections = normalizeModelSections(modelsResult.value?.data?.data);
        setModelSections(sections);
        setSelectedModel((previous) => resolveSelectedModel(previous, sections));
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
          const resolved = resolveSelectedDatabase(previous, options);
          if (!resolved.collectionsStillValid) setSelectedDatabaseCollections([]);
          return resolved.selectedDatabase;
        });
      } else {
        console.error('Failed to load vector databases:', databasesResult.reason);
        setDatabaseOptions([]);
        setSelectedDatabase('');
        setSelectedDatabaseCollections([]);
      }
      setIsDatabaseLoading(false);

      if (toolsResult.status === 'fulfilled') {
        const categories = normalizeToolCategories(toolsResult.value?.data?.data);
        setToolCategories(categories);
        setSelectedTool((previous) => resolveSelectedTool(previous, categories));
      } else {
        console.error('Failed to load discovery tools:', toolsResult.reason);
        setToolCategories([]);
        setSelectedTool('');
      }
      setIsToolLoading(false);

      if (agentsResult.status === 'fulfilled') {
        setAgentOptions(normalizeAgentPickerOptions(agentsResult.value));
      } else {
        console.error('Failed to load agents:', agentsResult.reason);
        setAgentOptions([]);
      }
      setIsAgentLoading(false);
    };

    loadDiscoveryData();

    return () => {
      isMounted = false;
    };
  }, []);

  const collectionFetchTicketRef = useRef(0);

  const handleSelectDatabase = useCallback(
    async (dbId) => {
      // Each selection gets a unique ticket; after the async call we verify
      // the ticket is still current before committing state, so a response
      // from a superseded selection is silently discarded.
      const ticket = ++collectionFetchTicketRef.current;

      setSelectedDatabase(dbId);
      // Clear immediately so we never show collections for a previous database
      // while the new request is in flight.
      setSelectedDatabaseCollections([]);

      if (!dbId) {
        return;
      }

      // Immediately seed from embedded collections in the list response (synchronous)
      const embeddedOption = databaseOptions.find((db) => db.id === dbId);
      const embeddedCollections = (embeddedOption?.collections || [])
        .map((col) => (typeof col === 'string' ? col : col?.id || col?.name))
        .filter(Boolean);
      if (embeddedCollections.length > 0) {
        setSelectedDatabaseCollections(embeddedCollections);
      }

      // Also fetch from the detail endpoint to ensure up-to-date collection IDs
      try {
        const response = await getVectorDatabaseCollections(dbId);
        // Discard if the user has already selected a different database
        if (ticket !== collectionFetchTicketRef.current) return;
        const responseData = response?.data;
        const rawCollections =
          responseData?.data?.collections ??
          responseData?.collections ??
          (Array.isArray(responseData?.data) ? responseData.data : null) ??
          [];
        const collectionIds = rawCollections
          .map((col) => (typeof col === 'string' ? col : col?.id || col?.name))
          .filter(Boolean);
        // Use detail endpoint result if non-empty, otherwise keep embedded
        if (collectionIds.length > 0) {
          setSelectedDatabaseCollections(collectionIds);
        } else if (embeddedCollections.length === 0) {
          setSelectedDatabaseCollections([]);
        }
      } catch {
        if (ticket !== collectionFetchTicketRef.current) return;
        // Keep whatever we already set from embedded collections
        if (embeddedCollections.length === 0) {
          setSelectedDatabaseCollections([]);
        }
      }
    },
    [databaseOptions]
  );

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

  const handleAttachAgent = useCallback((agent) => {
    setAttachedAgent(agent || null);
  }, []);

  const handleStopMessage = useCallback(() => {
    if (activeRequestRef.current) {
      activeRequestRef.current.abort();
      activeRequestRef.current = null;
    }
    setIsSending(false);
  }, []);

  const submitDashboardMessage = useCallback(
    async ({ message, voiceMode = false }) => {
      const trimmed = message?.trim();
      if (!trimmed) {
        return;
      }
      if (!voiceMode && isSending) {
        return;
      }

      if (!voiceMode) {
        setInputValue('');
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
      let request = null;
      try {
        request = dispatch(
          sendDashboardMessage({
            conversationId: targetConversationId,
            message: trimmed,
            provider,
            model: selectedModel,
            databaseId: selectedDatabase || '',
            vectordbCollections: selectedDatabaseCollections,
            toolCategories: resolvedToolCategories,
            allowedTools: resolvedAllowedTools,
            webSearchEnabled,
            vaultKeys: allVaults?.map((v) => v.key) || [],
            voiceMode,
            attachedAgent: voiceMode ? null : attachedAgent,
          })
        );
        activeRequestRef.current = request;
        await request;
        if (!voiceMode) {
          setAttachedAgent(null);
        }
      } finally {
        if (activeRequestRef.current === request) {
          activeRequestRef.current = null;
          setIsSending(false);
        } else if (!activeRequestRef.current) {
          setIsSending(false);
        }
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
      selectedDatabaseCollections,
      selectedTool,
      toolCategories,
      webSearchEnabled,
      allVaults,
      attachedAgent,
    ]
  );

  // Prompt enhancement metadata for the dashboard chat.
  // Tools are intentionally NOT sent here — to include them, add
  // `toolsPart({ toolCategories: ..., allowedTools: ... })` to the compose call.
  const getEnhanceMetadata = useCallback(() => {
    const provider =
      modelSections.find((section) => section.models.includes(selectedModel))?.provider ??
      modelSections[0]?.provider ??
      '';

    return composeEnhancePayload(
      modelPart({ provider, model: selectedModel }),
      webSearchPart(webSearchEnabled),
      databasePart({
        databaseId: selectedDatabase || '',
        vectordbCollections: selectedDatabaseCollections,
      })
    );
  }, [
    modelSections,
    selectedModel,
    webSearchEnabled,
    selectedDatabase,
    selectedDatabaseCollections,
  ]);

  const handleEnhancedPrompt = useCallback((text) => {
    setInputValue(text);
  }, []);

  const handleSend = useCallback(
    async (eventOrMessage) => {
      let messageToSend = inputValue;

      if (typeof eventOrMessage === 'string') {
        messageToSend = eventOrMessage;
      } else if (eventOrMessage?.preventDefault) {
        eventOrMessage.preventDefault();
      }

      await submitDashboardMessage({ message: messageToSend, voiceMode: false });
    },
    [inputValue, submitDashboardMessage]
  );

  const handleAbortVoiceTurn = useCallback(() => {
    if (activeRequestRef.current) {
      activeRequestRef.current.abort();
      activeRequestRef.current = null;
    }
    setIsSending(false);
  }, []);

  const handleVoiceTranscript = useCallback(
    (text) => {
      submitDashboardMessage({ message: text, voiceMode: true });
    },
    [submitDashboardMessage]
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
    onUserTranscript: handleVoiceTranscript,
    onAbortCurrentTurn: handleAbortVoiceTurn,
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

  // Message action handlers for Dashboard chat
  const handleEditMessage = useCallback((message) => {
    if (!message?.id) return;

    // Get the message content
    const content = message.content || message.data || '';

    // Paste the content into the input as a new message
    setInputValue(content);
  }, []);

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
          const originalWebSearchEnabled = originalMetadata.webSearchEnabled || false;
          const originalVaultKeys = allVaults?.map((v) => v.key) || [];
          const originalAttachedAgent = originalMetadata.attachedAgentId
            ? {
                id: originalMetadata.attachedAgentId,
                name: originalMetadata.attachedAgentName || 'Agent',
              }
            : null;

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
              webSearchEnabled: originalWebSearchEnabled,
              vaultKeys: originalVaultKeys,
              attachedAgent: originalAttachedAgent,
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

  const [isDownloadingConversation, setIsDownloadingConversation] = useState(false);

  const handleDownloadConversation = useCallback(async () => {
    if (isDownloadingConversation) return;
    const conv = conversations[activeConversationId];
    if (!conv?.messages?.length) return;
    setIsDownloadingConversation(true);
    try {
      await downloadConversation(conv.messages, null, 'Dashboard Conversation');
    } finally {
      setIsDownloadingConversation(false);
    }
  }, [isDownloadingConversation, conversations, activeConversationId]);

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
        webSearchEnabled={webSearchEnabled}
        onToggleWebSearch={setWebSearchEnabled}
        toolCategories={toolCategories}
        isToolLoading={isToolLoading}
        selectedDatabase={selectedDatabase}
        onSelectDatabase={handleSelectDatabase}
        databaseOptions={databaseOptions}
        isDatabaseLoading={isDatabaseLoading}
        onEnhancePrompt={handleEnhancedPrompt}
        getEnhanceMetadata={getEnhanceMetadata}
        fullName={fullName}
        vaultVariables={allVaults}
        onVaultCreated={handleVaultCreated}
        agentOptions={agentOptions}
        isAgentLoading={isAgentLoading}
        onAgentSelect={handleAttachAgent}
        isVoiceActive={voice.isVoiceActive}
        isVoiceConnecting={voice.isVoiceConnecting}
        onVoiceActivate={voice.activateVoice}
        onVoiceDeactivate={voice.deactivateVoice}
        isVoiceListening={voice.isListening}
        isVoiceSpeaking={voice.isSpeaking}
        voiceTranscript={voice.transcript}
        voiceInterimTranscript={voice.interimTranscript}
        voiceNoiseGateStatus={voice.noiseGateStatus}
        voicePreferences={voice.voicePreferences}
        onVoicePreferencesChange={voice.setVoicePreferences}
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
      webSearchEnabled={webSearchEnabled}
      onToggleWebSearch={setWebSearchEnabled}
      toolCategories={toolCategories}
      isToolLoading={isToolLoading}
      selectedDatabase={selectedDatabase}
      onSelectDatabase={handleSelectDatabase}
      databaseOptions={databaseOptions}
      isDatabaseLoading={isDatabaseLoading}
      onEnhancePrompt={handleEnhancedPrompt}
      getEnhanceMetadata={getEnhanceMetadata}
      vaultVariables={allVaults}
      onVaultCreated={handleVaultCreated}
      agentOptions={agentOptions}
      isAgentLoading={isAgentLoading}
      onAgentSelect={handleAttachAgent}
      onEditMessage={handleEditMessage}
      onRetryMessage={handleRetryMessage}
      onShareMessage={handleShareMessage}
      onDownloadConversation={handleDownloadConversation}
      isDownloadingConversation={isDownloadingConversation}
      isVoiceActive={voice.isVoiceActive}
      isVoiceConnecting={voice.isVoiceConnecting}
      onVoiceActivate={voice.activateVoice}
      onVoiceDeactivate={voice.deactivateVoice}
      isVoiceListening={voice.isListening}
      isVoiceSpeaking={voice.isSpeaking}
      voiceTranscript={voice.transcript}
      voiceInterimTranscript={voice.interimTranscript}
      voiceNoiseGateStatus={voice.noiseGateStatus}
      voicePreferences={voice.voicePreferences}
      onVoicePreferencesChange={voice.setVoicePreferences}
    />
  );
}
