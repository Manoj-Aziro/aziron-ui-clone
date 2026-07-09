import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';

import ChatView from '@/components/dashboard/chat-view';
import LandingView from '@/components/dashboard/landing-view';
import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';
import {
  DASHBOARD_CHAT_STORAGE_KEY,
  addMessage,
  ensureConversationExists,
  hydrateFromStorage,
  sendDashboardMessage,
  setActiveConversation,
  setConversationStatus,
  setConversationVoiceSummary,
} from '@/redux/slices/dashboardChatSlice';
import {
  getDiscoveryModels,
  getDiscoveryTools,
  getVectorDatabases,
  getVectorDatabaseCollections,
  getAgents,
  getAgent,
  listSkills,
  getSkill,
} from '@/services/apiService';
import {
  normalizeSkill,
  normalizeSkillsListResponse,
} from '@/components/skills/utils/skillNormalizers';
import {
  createConversationId,
  normalizeModelSections,
  normalizeDatabaseOptions,
  normalizeToolCategories,
} from '@/utils/dashboard-data';
import {
  attachmentContextPart,
  composeEnhancePayload,
  databasePart,
  modelPart,
  webSearchPart,
} from '@/lib/promptEnhancement';
import { useAuthUser } from '@/hooks/use-auth';
import { useVaults } from '@/hooks/useVaults';
import { useVoiceDashboard } from '@/hooks/use-voice-dashboard';
import { downloadConversation } from '@/utils/conversation-download-util';
import { generateFilePreview } from '@/lib/filePreviewGenerator';
import { fileRegistry } from '@/redux/slices/chat/fileRegistry';
import { convertToBase64 } from '@/utils';

const DASHBOARD_PERSIST_DEBOUNCE_MS = 400;
const DASHBOARD_SKILL_PICKER_LIMIT = 100;

// AUTO_MODEL_VALUE is the sentinel for "let the backend auto-router pick the model".
const AUTO_MODEL_VALUE = 'auto';
const createDashboardUploadId = () =>
  typeof globalThis !== 'undefined' &&
  globalThis.crypto &&
  typeof globalThis.crypto.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `dashboard-file-${Date.now()}-${Math.random().toString(36).slice(2)}`;

const buildFileContextPrompt = (files) => {
  const fileBlocks = files
    .filter((file) => file.status === 'completed')
    .map((file, index) => {
      const text = String(file.extractedText || '').trim();
      if (!text) return '';
      return [
        `File ${index + 1}: ${file.name}`,
        `Type: ${file.type || 'unknown'}`,
        'Content:',
        text,
      ].join('\n');
    })
    .filter(Boolean);

  if (!fileBlocks.length) {
    return '';
  }

  return [
    'The user attached the following file content. Use it as context for the request.',
    fileBlocks.join('\n\n---\n\n'),
  ].join('\n\n');
};

const buildDashboardFileAttachments = (files) =>
  files
    .filter((file) => file.status === 'completed')
    .map((file) => ({
      id: file.id,
      name: file.name,
      size: file.size,
      type: file.type,
      fileRefId: file.fileRefId,
      data: file.data,
      preview: file.preview,
      extractedText: file.extractedText,
      uploadStatus: 'completed',
      uploadProgress: 100,
    }));

function resolveSelectedModel(previous, sections) {
  // No models for this org → keep empty so the picker shows its "no models" state.
  if (sections.length === 0) return '';
  // Preserve a valid prior explicit pick, or an explicit Auto selection.
  if (previous === AUTO_MODEL_VALUE) return AUTO_MODEL_VALUE;
  const selectionExists = sections.some((section) => section.models.includes(previous));
  if (selectionExists && previous) return previous;
  // Default to Auto when there is no valid prior pick.
  return AUTO_MODEL_VALUE;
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

const normalizeSkillPickerOption = (skill) => {
  const id = skill?.id ?? skill?.skill_id ?? skill?.uuid;
  const slug = skill?.slug ?? skill?.name;
  const name = skill?.name ?? skill?.title ?? slug;

  if (!id || !name) {
    return null;
  }

  return {
    ...skill,
    id: String(id),
    slug: slug ? String(slug) : '',
    name: String(name),
    description: skill?.description ?? skill?.summary ?? '',
    files: Array.isArray(skill?.files) ? skill.files : [],
  };
};

const normalizeSkillPickerOptions = (value) => {
  const normalized = normalizeSkillsListResponse(value, {
    limit: DASHBOARD_SKILL_PICKER_LIMIT,
    offset: 0,
  });

  return normalized.items.map(normalizeSkillPickerOption).filter(Boolean);
};

const buildSkillFilesPayload = (skills) => {
  if (!Array.isArray(skills)) {
    return [];
  }

  return skills.flatMap((skill) => {
    if (!skill || !Array.isArray(skill.files)) {
      return [];
    }

    return skill.files
      .map((file) => {
        const filePath = file?.file_path ?? file?.filePath ?? file?.path ?? file?.name;
        if (!filePath) {
          return null;
        }

        return {
          file_path: String(filePath),
          content: String(file?.content ?? file?.body ?? ''),
        };
      })
      .filter(Boolean);
  });
};

const buildSkillMetadataPayload = (skills) => {
  if (!Array.isArray(skills)) {
    return [];
  }

  return skills
    .map((skill) => {
      const id = skill?.id ?? skill?.skill_id ?? skill?.uuid;
      const name = skill?.name ?? skill?.title ?? skill?.slug;
      const slug = skill?.slug;

      if (!id && !name && !slug) {
        return null;
      }

      return {
        ...(id ? { id: String(id) } : {}),
        ...(name ? { name: String(name) } : {}),
        ...(slug ? { slug: String(slug) } : {}),
      };
    })
    .filter(Boolean);
};

const hydrateDashboardSkill = async (skill) => {
  const skillId = skill?.id ?? skill?.skill_id ?? skill?.uuid;
  if (!skillId) {
    return skill;
  }

  try {
    const hydrated = normalizeSkill(await getSkill(skillId));
    return normalizeSkillPickerOption({
      ...skill,
      ...hydrated,
      id: hydrated.id || skillId,
      name: hydrated.name || skill?.name,
      slug: hydrated.slug || skill?.slug,
      files: Array.isArray(hydrated.files) ? hydrated.files : skill?.files,
    });
  } catch (error) {
    console.error('Failed to load selected skill details:', error);
    return skill;
  }
};

const hydrateDashboardSkills = async (skills) => {
  if (!Array.isArray(skills) || skills.length === 0) {
    return [];
  }

  const hydratedSkills = await Promise.all(skills.map(hydrateDashboardSkill));
  return hydratedSkills.filter(Boolean);
};

// The agent list API returns lightweight rows without full config (e.g. databases).
// Fetch the selected agent's detail and merge it so read-only selectors can reflect
// the agent's model / databases.
export const hydrateDashboardAgent = async (agent) => {
  const agentId = agent?.id ?? agent?.agent_id ?? agent?.uuid;
  if (!agentId) {
    return agent;
  }

  try {
    const response = await getAgent(agentId);
    const detail = response?.data?.data ?? response?.data ?? response;
    if (!detail || typeof detail !== 'object') {
      return agent;
    }
    return {
      ...agent,
      ...detail,
      id: String(agent.id ?? detail.id ?? agentId),
      name: agent.name ?? detail.name,
    };
  } catch (error) {
    console.error('Failed to load selected agent details:', error);
    return agent;
  }
};

const isInlineSkillFilePayload = (value) =>
  Boolean(
    value &&
    (value.file_path ||
      value.filePath ||
      ((value.path || value.name) && (value.content !== undefined || value.body !== undefined)))
  );

const buildInlineSkillFilesPayload = (skills) => {
  if (!Array.isArray(skills)) {
    return [];
  }

  return skills.filter(isInlineSkillFilePayload).map((file) => {
    const filePath = file?.file_path ?? file?.filePath ?? file?.path ?? file?.name;
    return {
      file_path: String(filePath),
      content: String(file?.content ?? file?.body ?? ''),
    };
  });
};

const resolveRetrySkillFilesPayload = async (skills) => {
  if (!Array.isArray(skills) || skills.length === 0) {
    return [];
  }

  const inlineFiles = buildInlineSkillFilesPayload(skills);
  if (inlineFiles.length > 0) {
    return inlineFiles;
  }

  return buildSkillFilesPayload(await hydrateDashboardSkills(skills));
};

const getDashboardProvider = ({ modelSections, selectedModel }) =>
  modelSections.find((section) => section.models.includes(selectedModel))?.provider ??
  modelSections[0]?.provider ??
  '';

const resolveDashboardToolSelection = ({ toolCategories, selectedTool }) => {
  if (!selectedTool) {
    return { resolvedToolCategories: [], resolvedAllowedTools: [] };
  }

  const matchingCategory = toolCategories.find((category) =>
    category.tools.some((tool) => tool.value === selectedTool)
  );

  if (!matchingCategory) {
    return { resolvedToolCategories: [], resolvedAllowedTools: [] };
  }

  return {
    resolvedToolCategories: [matchingCategory.category],
    resolvedAllowedTools: [selectedTool],
  };
};

const buildDashboardApiMessage = ({ trimmed, fileContext }) => {
  if (fileContext && trimmed) {
    return `${trimmed}\n\n${fileContext}`;
  }

  if (fileContext) {
    return `Please review the attached file content.\n\n${fileContext}`;
  }

  return trimmed;
};

const shouldBlockDashboardSubmit = ({
  trimmed,
  hasReadyFiles,
  voiceMode,
  isSending,
  isUploadingFiles,
  hasFileErrors,
}) => {
  if (!trimmed && !hasReadyFiles) {
    return true;
  }
  if (!voiceMode && isSending) {
    return true;
  }
  if (!voiceMode && isUploadingFiles) {
    toast.error('Please wait for all files to finish uploading');
    return true;
  }
  if (!voiceMode && hasFileErrors) {
    toast.error(
      'Cannot send message: one or more files failed to upload. Please remove failed files and try again.'
    );
    return true;
  }

  return false;
};

export const buildDashboardMessagePayload = ({
  targetConversationId,
  apiMessage,
  provider,
  selectedModel,
  selectedDatabase,
  selectedDatabaseCollections,
  resolvedToolCategories,
  resolvedAllowedTools,
  webSearchEnabled,
  allVaults,
  voiceMode,
  attachedAgent,
  attachedSkills,
  fileAttachments,
  trimmed,
}) => {
  const skills = voiceMode ? [] : buildSkillFilesPayload(attachedSkills);
  const skillNames = voiceMode
    ? []
    : attachedSkills
        .map((skill) => (typeof skill?.name === 'string' ? skill.name.trim() : ''))
        .filter(Boolean);
  const skillMetadata = voiceMode ? [] : buildSkillMetadataPayload(attachedSkills);
  // A selected agent runs with its own model and databases, so the dashboard's
  // model / database selections are omitted from the payload — the API does not
  // expect them when an agent is attached.
  const agentAttached = !voiceMode && Boolean(attachedAgent);

  const messagePayload = {
    conversationId: targetConversationId,
    message: apiMessage,
    provider,
    toolCategories: resolvedToolCategories,
    allowedTools: resolvedAllowedTools,
    webSearchEnabled,
    vaultKeys: allVaults?.map((v) => v.key) || [],
    voiceMode,
    attachedAgent: voiceMode ? null : attachedAgent,
    skillNames,
    skillMetadata,
  };

  if (!agentAttached) {
    messagePayload.model = selectedModel;
    messagePayload.databaseId = selectedDatabase || '';
    messagePayload.vectordbCollections = selectedDatabaseCollections;
  }

  if (skills.length > 0) {
    messagePayload.skills = skills;
  }

  if (fileAttachments.length > 0) {
    messagePayload.displayMessage = trimmed;
    messagePayload.fileAttachments = fileAttachments;
  }

  return messagePayload;
};

const normalizeDashboardLabelNames = (values) =>
  Array.isArray(values)
    ? values.map((value) => (typeof value === 'string' ? value.trim() : '')).filter(Boolean)
    : [];

const getAttachedAgentName = (agent) =>
  typeof agent?.name === 'string'
    ? agent.name.trim()
    : typeof agent?.title === 'string'
      ? agent.title.trim()
      : typeof agent?.display_name === 'string'
        ? agent.display_name.trim()
        : '';

const buildAttachedDisplayMessage = ({ message, attachedName, skillNames = [] }) => {
  const baseMessage = typeof message === 'string' ? message.trim() : '';
  if (!baseMessage) {
    return baseMessage;
  }

  const labels = [attachedName, ...normalizeDashboardLabelNames(skillNames)]
    .filter(Boolean)
    .map((name) => `/${name}`)
    .filter((label, index, values) => values.indexOf(label) === index);

  if (labels.length === 0) {
    return baseMessage;
  }

  const missingLabels = labels.filter((label) => !baseMessage.includes(label));
  if (missingLabels.length === 0) {
    return baseMessage;
  }

  return `${missingLabels.join(' ')} ${baseMessage}`;
};

const buildOptimisticDashboardUserMessage = ({
  attachedAgent,
  attachedSkills,
  fileAttachments,
  trimmed,
  voiceMode,
}) => {
  const attachedAgentName = voiceMode ? '' : getAttachedAgentName(attachedAgent);
  const skillNames = voiceMode
    ? []
    : attachedSkills
        .map((skill) => (typeof skill?.name === 'string' ? skill.name.trim() : ''))
        .filter(Boolean);
  const content = buildAttachedDisplayMessage({
    message: trimmed,
    attachedName: attachedAgentName,
    skillNames,
  });
  const metadata =
    attachedAgentName || skillNames.length > 0
      ? {
          attachedAgentName,
          skillNames,
          originalContent: trimmed,
        }
      : undefined;

  return {
    content,
    fileAttachments: Array.isArray(fileAttachments) ? fileAttachments : [],
    metadata,
  };
};

const dispatchOptimisticDashboardUserMessage = ({
  conversationId,
  dispatch,
  fileAttachments,
  metadata,
  message,
}) => {
  dispatch(ensureConversationExists({ conversationId }));
  dispatch(
    addMessage({
      conversationId,
      message: {
        role: 'user',
        content: message,
        fileAttachments,
        metadata,
      },
    })
  );
  dispatch(setActiveConversation(conversationId));
  dispatch(setConversationVoiceSummary({ conversationId, summary: null }));
  dispatch(
    setConversationStatus({
      conversationId,
      status: 'loading',
      error: null,
    })
  );
};

const getRetrySourceMessage = ({ conversation, message }) => {
  const messageIndex = conversation.messages.findIndex((m) => m.id === message.id);
  if (messageIndex <= 0) {
    return null;
  }

  const previousMessage = conversation.messages[messageIndex - 1];
  return previousMessage.role === 'user' ? previousMessage : null;
};

const stripAttachedLabelsFromMessage = (content, metadata = {}) => {
  let cleanContent = typeof content === 'string' ? content.trim() : '';
  const labels = [
    typeof metadata.attachedAgentName === 'string' ? metadata.attachedAgentName.trim() : '',
    ...(Array.isArray(metadata.skillNames)
      ? metadata.skillNames.map((name) => (typeof name === 'string' ? name.trim() : ''))
      : []),
  ]
    .filter(Boolean)
    .map((name) => `/${name}`);

  labels.forEach((label) => {
    if (cleanContent === label) {
      cleanContent = '';
    } else if (cleanContent.startsWith(`${label} `)) {
      cleanContent = cleanContent.slice(label.length).trimStart();
    }
  });

  return cleanContent;
};

const getRetryMessageContent = (previousMessage) => {
  const metadata = previousMessage?.metadata || {};
  const originalContent =
    typeof metadata.originalContent === 'string' ? metadata.originalContent.trim() : '';

  if (originalContent) {
    return originalContent;
  }

  return stripAttachedLabelsFromMessage(
    previousMessage.content || previousMessage.data || '',
    metadata
  );
};

export const buildRetryMessagePayload = async ({
  previousMessage,
  message,
  routeConversationId,
  allVaults,
}) => {
  const content = getRetryMessageContent(previousMessage);
  const previousFileAttachments = Array.isArray(previousMessage.fileAttachments)
    ? previousMessage.fileAttachments
    : [];
  const fileContext = buildFileContextPrompt(
    previousFileAttachments.map((file) => ({
      ...file,
      status: 'completed',
    }))
  );
  const retryMessage = buildDashboardApiMessage({ trimmed: content, fileContext });

  // Get original configuration from the assistant message metadata
  const originalMetadata = message.metadata || {};
  const originalAttachedAgent = originalMetadata.attachedAgentId
    ? {
        id: originalMetadata.attachedAgentId,
        name: originalMetadata.attachedAgentName || 'Agent',
      }
    : null;
  const originalSkills = Array.isArray(originalMetadata.skills) ? originalMetadata.skills : [];
  const skillNames = originalSkills
    .map((skill) => (typeof skill?.name === 'string' ? skill.name.trim() : ''))
    .filter(Boolean);
  const retrySkillFiles = await resolveRetrySkillFilesPayload(originalSkills);

  const retryPayload = {
    conversationId: routeConversationId,
    message: retryMessage,
    provider: originalMetadata.provider,
    toolCategories: originalMetadata.toolCategories || [],
    allowedTools: originalMetadata.allowedTools || [],
    skills: retrySkillFiles,
    skillNames,
    skillMetadata: buildSkillMetadataPayload(originalSkills),
    webSearchEnabled: originalMetadata.webSearchEnabled || false,
    vaultKeys: allVaults?.map((v) => v.key) || [],
    attachedAgent: originalAttachedAgent,
  };

  // Mirror the send path: when the retried message ran with an agent, its model
  // and database are not resent (the agent supplies its own).
  if (!originalAttachedAgent) {
    retryPayload.model = originalMetadata.model;
    retryPayload.databaseId = originalMetadata.databaseId || '';
  }

  if (previousFileAttachments.length > 0) {
    retryPayload.displayMessage = content;
    retryPayload.fileAttachments = previousFileAttachments;
  }

  return retryPayload;
};

export default function Dashboard() {
  const { t } = useTranslation('dashboard');
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { conversationId: routeConversationId } = useParams();
  const authUser = useAuthUser();
  const { vaults: vaultVariables, refetch: refetchVaults } = useVaults();

  const [inputValue, setInputValue] = useState('');
  const [uploadedFiles, setUploadedFiles] = useState([]);
  const [uploadError, setUploadError] = useState(null);
  const [selectedModel, setSelectedModel] = useState(AUTO_MODEL_VALUE);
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
  const [skillOptions, setSkillOptions] = useState([]);
  const [isSkillLoading, setIsSkillLoading] = useState(true);
  const [attachedSkills, setAttachedSkills] = useState([]);
  // Drives the composer to re-seed agent/skill chips when editing a sent message.
  const [mentionRestore, setMentionRestore] = useState(null);
  const editRestoreTokenRef = useRef(0);
  const latestPersistStateRef = useRef({
    conversations: {},
    conversationOrder: [],
    activeConversationId: null,
  });
  const lastPersistedPayloadRef = useRef('');
  const persistTimeoutRef = useRef(null);
  const persistIdleCallbackRef = useRef(null);
  const activeRequestRef = useRef(null);
  const uploadedFilesRef = useRef([]);
  const registeredFileRefsRef = useRef(new Set());

  const { conversations, conversationOrder, activeConversationId } = useSelector(
    (state) => state.dashboardChat
  );

  useEffect(() => {
    uploadedFilesRef.current = uploadedFiles;
  }, [uploadedFiles]);

  useEffect(() => {
    const registeredFileRefs = registeredFileRefsRef.current;

    return () => {
      registeredFileRefs.forEach((fileRefId) => {
        fileRegistry.remove(fileRefId);
      });
      registeredFileRefs.clear();
    };
  }, []);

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

  const isUploadingFiles = uploadedFiles.some((file) => file.status === 'uploading');
  const hasFileErrors = uploadedFiles.some((file) => file.status === 'error');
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
      const [modelsResult, databasesResult, toolsResult, agentsResult, skillsResult] =
        await Promise.allSettled([
          getDiscoveryModels(),
          getVectorDatabases(),
          getDiscoveryTools(),
          getAgents(),
          listSkills({ limit: DASHBOARD_SKILL_PICKER_LIMIT, offset: 0 }),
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

      if (skillsResult.status === 'fulfilled') {
        setSkillOptions(normalizeSkillPickerOptions(skillsResult.value));
      } else {
        console.error('Failed to load skills:', skillsResult.reason);
        setSkillOptions([]);
      }
      setIsSkillLoading(false);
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

  const handleFileSelect = useCallback(async (file) => {
    if (!file) {
      return;
    }

    const id = createDashboardUploadId();
    const fileRefId = fileRegistry.register(file);
    registeredFileRefsRef.current.add(fileRefId);

    setUploadError(null);

    let preview = null;
    let data = null;
    try {
      preview = await generateFilePreview(file);
    } catch {
      preview = null;
    }
    try {
      data = await convertToBase64(file);
    } catch {
      data = null;
    }

    setUploadedFiles((current) => [
      ...current,
      {
        id,
        name: file.name,
        size: file.size,
        type: file.type,
        status: 'uploading',
        progress: 0,
        fileRefId,
        data,
        preview,
      },
    ]);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await apiClient.post(API_ENDPOINTS.FILES.EXTRACT_TEXT, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const extractedText = response?.data?.text || response?.text || '';

      if (!String(extractedText).trim()) {
        throw new Error('No readable text was found in this file.');
      }

      setUploadedFiles((current) =>
        current.map((item) =>
          item.id === id
            ? {
                ...item,
                status: 'completed',
                progress: 100,
                extractedText,
                uploadStatus: 'completed',
                uploadProgress: 100,
              }
            : item
        )
      );
      toast.success(`${file.name} uploaded successfully`);
    } catch (error) {
      const message =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error?.message ||
        'File upload failed';
      setUploadedFiles((current) =>
        current.map((item) =>
          item.id === id
            ? {
                ...item,
                status: 'error',
                progress: 100,
                error: message,
                uploadStatus: 'error',
                uploadProgress: 100,
              }
            : item
        )
      );
      setUploadError(message);
      toast.error(`Upload failed: ${message}`);
    }
  }, []);

  const handleFileRemove = useCallback((fileId) => {
    setUploadedFiles((current) => {
      const fileToRemove = current.find((file) => file.id === fileId);
      if (fileToRemove?.fileRefId) {
        fileRegistry.remove(fileToRemove.fileRefId);
        registeredFileRefsRef.current.delete(fileToRemove.fileRefId);
      }
      return current.filter((file) => file.id !== fileId);
    });
    setUploadError(null);
  }, []);

  const handleClearUploadedFiles = useCallback((options = {}) => {
    const preserveRegistry = options?.preserveRegistry === true;
    setUploadedFiles((current) => {
      if (!preserveRegistry) {
        current.forEach((file) => {
          if (file.fileRefId) {
            fileRegistry.remove(file.fileRefId);
            registeredFileRefsRef.current.delete(file.fileRefId);
          }
        });
      }
      return [];
    });
    setUploadError(null);
  }, []);

  const handleAttachAgent = useCallback((agent) => {
    if (!agent) {
      setAttachedAgent(null);
      return;
    }
    // Show the chip immediately with the lightweight list data, then hydrate the full
    // agent detail (databases, config) in the background for the read-only selectors.
    setAttachedAgent(agent);
    setAttachedSkills([]);
    hydrateDashboardAgent(agent).then((hydrated) => {
      if (!hydrated) return;
      setAttachedAgent((current) =>
        current && String(current.id) === String(hydrated.id) ? hydrated : current
      );
    });
  }, []);

  const handleAttachSkill = useCallback((skill) => {
    setAttachedSkills(skill ? [skill] : []);
    if (skill) {
      setAttachedAgent(null);
    }
  }, []);

  const handleAttachSkills = useCallback((skills) => {
    const nextSkills = Array.isArray(skills) ? skills : [];
    setAttachedSkills(nextSkills);
    if (nextSkills.length > 0) {
      setAttachedAgent(null);
    }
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
      const fileContext = voiceMode ? '' : buildFileContextPrompt(uploadedFiles);
      const fileAttachments = voiceMode ? [] : buildDashboardFileAttachments(uploadedFiles);
      const hasReadyFiles = fileAttachments.length > 0 && fileContext.trim().length > 0;

      if (
        shouldBlockDashboardSubmit({
          trimmed,
          hasReadyFiles,
          voiceMode,
          isSending,
          isUploadingFiles,
          hasFileErrors,
        })
      ) {
        return;
      }

      if (!voiceMode) {
        // Reset the composer (text + attachments) for THIS send synchronously. The
        // attachedAgent/attachedSkills consumed below are closure constants, so
        // clearing the state here does not affect the message/payload built for this
        // send. Clearing synchronously (rather than after the response) prevents a
        // still-in-flight earlier request from later wiping an attachment the user
        // restored via the edit action while that request was pending.
        setInputValue('');
        setAttachedAgent(null);
        setAttachedSkills([]);
      }

      const targetConversationId = routeConversationId ?? createConversationId();

      const provider = getDashboardProvider({ modelSections, selectedModel });
      const { resolvedToolCategories, resolvedAllowedTools } = resolveDashboardToolSelection({
        toolCategories,
        selectedTool,
      });

      setIsSending(true);
      let request = null;
      try {
        const apiMessage = buildDashboardApiMessage({ trimmed, fileContext });
        const optimisticUserMessage = buildOptimisticDashboardUserMessage({
          attachedAgent,
          attachedSkills,
          fileAttachments,
          trimmed,
          voiceMode,
        });

        dispatchOptimisticDashboardUserMessage({
          conversationId: targetConversationId,
          dispatch,
          fileAttachments: optimisticUserMessage.fileAttachments,
          metadata: optimisticUserMessage.metadata,
          message: optimisticUserMessage.content,
        });
        if (!routeConversationId) {
          navigate(`/dashboard/${targetConversationId}`, { replace: false });
        }
        if (!voiceMode && fileAttachments.length > 0) {
          handleClearUploadedFiles({ preserveRegistry: true });
        }

        const resolvedAttachedSkills =
          voiceMode || attachedSkills.length === 0
            ? []
            : await hydrateDashboardSkills(attachedSkills);
        const messagePayload = buildDashboardMessagePayload({
          targetConversationId,
          apiMessage,
          provider,
          selectedModel,
          selectedDatabase,
          selectedDatabaseCollections,
          resolvedToolCategories,
          resolvedAllowedTools,
          webSearchEnabled,
          voiceMode,
          attachedAgent,
          attachedSkills: resolvedAttachedSkills,
          allVaults,
          fileAttachments,
          trimmed,
        });
        messagePayload.skipUserMessage = true;

        request = dispatch(sendDashboardMessage(messagePayload));
        activeRequestRef.current = request;
        await request;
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
      uploadedFiles,
      isUploadingFiles,
      hasFileErrors,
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
      handleClearUploadedFiles,
      attachedAgent,
      attachedSkills,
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
      }),
      // Give the enhancer the attached agent/skill context so the rewrite is
      // relevant to what the prompt will run against (no-op when none attached).
      attachmentContextPart({ agent: attachedAgent, skills: attachedSkills })
    );
  }, [
    modelSections,
    selectedModel,
    webSearchEnabled,
    selectedDatabase,
    selectedDatabaseCollections,
    attachedAgent,
    attachedSkills,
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
  const handleEditMessage = useCallback(
    (message) => {
      if (!message?.id) return;

      const metadata =
        message.metadata && typeof message.metadata === 'object' ? message.metadata : {};
      // Prefer the clean original text; otherwise strip the /Agent /Skill labels that
      // were prepended to the displayed content.
      const content =
        typeof metadata.originalContent === 'string' && metadata.originalContent.length > 0
          ? metadata.originalContent
          : stripAttachedLabelsFromMessage(message.content || message.data || '', metadata);

      // Recover the full agent/skill objects from the loaded picker options so the
      // restored chips (and the outgoing payload) carry ids/config, not just names.
      const agentName =
        typeof metadata.attachedAgentName === 'string' ? metadata.attachedAgentName.trim() : '';
      const restoredAgent = agentName
        ? (agentOptions.find(
            (option) => String(option.name).toLowerCase() === agentName.toLowerCase()
          ) ?? {
            id: metadata.attachedAgentId ? String(metadata.attachedAgentId) : agentName,
            name: agentName,
          })
        : null;

      const skillNames = Array.isArray(metadata.skills)
        ? metadata.skills.map((skill) => skill?.name ?? skill?.title ?? skill?.slug)
        : Array.isArray(metadata.skillNames)
          ? metadata.skillNames
          : [];
      // An agent and skills are mutually exclusive; only restore skills when there
      // is no agent.
      const restoredSkills = restoredAgent
        ? []
        : skillNames
            .map((name) => {
              const trimmed = typeof name === 'string' ? name.trim() : '';
              if (!trimmed) return null;
              return (
                skillOptions.find(
                  (option) => String(option.name).toLowerCase() === trimmed.toLowerCase()
                ) ?? { id: trimmed, name: trimmed }
              );
            })
            .filter(Boolean);

      setInputValue(content);
      if (restoredAgent) {
        // Reuse the attach path so the read-only selectors hydrate from the agent.
        handleAttachAgent(restoredAgent);
      } else {
        setAttachedAgent(null);
        setAttachedSkills(restoredSkills);
      }

      // Bump the token so the composer re-seeds the chips for this edit.
      editRestoreTokenRef.current += 1;
      setMentionRestore({
        token: editRestoreTokenRef.current,
        agent: restoredAgent,
        skills: restoredSkills,
      });
    },
    [agentOptions, skillOptions, handleAttachAgent]
  );

  const handleRetryMessage = useCallback(
    async (message) => {
      if (!conversation || !routeConversationId) return;

      const previousMessage = getRetrySourceMessage({ conversation, message });
      if (!previousMessage) {
        return;
      }

      // Send the previous user message with original configuration
      setIsSending(true);
      const retryPayload = await buildRetryMessagePayload({
        previousMessage,
        message,
        routeConversationId,
        allVaults,
      });

      dispatch(sendDashboardMessage(retryPayload)).finally(() => {
        setIsSending(false);
      });

      toast.info(t('retryingMessage'));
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
        attachedAgent={attachedAgent}
        skillOptions={skillOptions}
        isSkillLoading={isSkillLoading}
        onSkillSelect={handleAttachSkill}
        onSkillsSelect={handleAttachSkills}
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
        uploadedFiles={uploadedFiles}
        uploadError={uploadError}
        onFileSelect={handleFileSelect}
        onFileValidationError={setUploadError}
        onFileRemove={handleFileRemove}
        onClearUploadedFiles={handleClearUploadedFiles}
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
      attachedAgent={attachedAgent}
      skillOptions={skillOptions}
      isSkillLoading={isSkillLoading}
      onSkillSelect={handleAttachSkill}
      onSkillsSelect={handleAttachSkills}
      mentionRestore={mentionRestore}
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
      uploadedFiles={uploadedFiles}
      uploadError={uploadError}
      onFileSelect={handleFileSelect}
      onFileValidationError={setUploadError}
      onFileRemove={handleFileRemove}
      onClearUploadedFiles={handleClearUploadedFiles}
    />
  );
}
