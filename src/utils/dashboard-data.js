import { safeRandomUUID } from '@/utils/uuid';

export const formatProviderLabel = (provider) => {
  if (typeof provider !== 'string') {
    return 'Unknown Provider';
  }

  const normalized = provider.replace(/[_-]/g, ' ').trim();
  if (!normalized) {
    return 'Unknown Provider';
  }

  return normalized
    .split(' ')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
};

export const normalizeModelSections = (rawData) => {
  if (!rawData || typeof rawData !== 'object') {
    return [];
  }

  const orderedProviders = [];
  const providerModelsMap = new Map();

  Object.entries(rawData).forEach(([groupKey, providerEntries]) => {
    if (!Array.isArray(providerEntries)) {
      return;
    }

    providerEntries.forEach((entry) => {
      const providerIdCandidate =
        (typeof entry?.provider === 'string' && entry.provider.trim()) || groupKey;

      if (!providerIdCandidate) {
        return;
      }

      const providerId = providerIdCandidate.trim();

      if (!providerModelsMap.has(providerId)) {
        providerModelsMap.set(providerId, new Set());
        orderedProviders.push(providerId);
      }

      const modelsSet = providerModelsMap.get(providerId);
      const models = Array.isArray(entry?.models) ? entry.models : [];

      models.forEach((model) => {
        if (typeof model === 'string' && model.trim()) {
          modelsSet.add(model.trim());
        }
      });
    });
  });

  return orderedProviders
    .map((providerId) => {
      const models = Array.from(providerModelsMap.get(providerId) ?? []);
      return {
        provider: providerId,
        providerLabel: formatProviderLabel(providerId),
        models,
      };
    })
    .filter((section) => section.models.length > 0);
};

const formatCategoryLabel = (category) => formatProviderLabel(category);
const formatToolLabel = (toolName) => formatProviderLabel(toolName);

export const normalizeToolCategories = (rawData) => {
  if (!rawData || typeof rawData !== 'object') {
    return [];
  }

  return Object.entries(rawData)
    .map(([categoryKey, tools]) => {
      if (!Array.isArray(tools)) {
        return null;
      }

      const normalizedTools = tools
        .map((tool) => {
          const name = typeof tool?.name === 'string' ? tool.name.trim() : '';
          if (!name) {
            return null;
          }

          const description = typeof tool?.description === 'string' ? tool.description.trim() : '';

          return {
            value: name,
            label: formatToolLabel(name),
            description,
          };
        })
        .filter(Boolean);

      if (normalizedTools.length === 0) {
        return null;
      }

      return {
        category: categoryKey,
        categoryLabel: formatCategoryLabel(categoryKey),
        tools: normalizedTools,
      };
    })
    .filter(Boolean);
};

export const normalizeDatabaseOptions = (rawData) => {
  if (!Array.isArray(rawData)) {
    return [];
  }

  return rawData
    .map((entry) => {
      const name = typeof entry?.name === 'string' ? entry.name.trim() : '';
      const idCandidate = typeof entry?.id === 'string' ? entry.id.trim() : '';

      if (!name) {
        return null;
      }

      return {
        id: idCandidate || name,
        name,
        collections: Array.isArray(entry.collections) ? entry.collections : [],
      };
    })
    .filter(Boolean);
};

// Always returns a valid UUID (see safeRandomUUID) so the backend's UUID
// conversation-id column accepts it even when the app is served over plain HTTP,
// where crypto.randomUUID() is unavailable.
export const createConversationId = () => safeRandomUUID();

// Build a short, human-readable conversation title from the first user message —
// mirrors the backend deriveConversationTitle (collapse whitespace, truncate ~60).
export const deriveConversationTitle = (message) => {
  const title = String(message ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!title) {
    return 'New Chat';
  }
  const MAX_LEN = 60;
  return title.length > MAX_LEN ? `${title.slice(0, MAX_LEN).trim()}…` : title;
};

// Optimistically upsert a conversation summary into the Recent Chats list so the
// sidebar updates instantly on send (Claude-web behaviour). Moves an existing id
// to the top; otherwise prepends. Shape matches processDashboardConversations.
export const upsertConversationToTop = (list, entry) => {
  if (!entry?.id) {
    return Array.isArray(list) ? list : [];
  }
  const rest = (Array.isArray(list) ? list : []).filter((item) => item.id !== entry.id);
  const existing = (Array.isArray(list) ? list : []).find((item) => item.id === entry.id);
  return [{ ...existing, ...entry }, ...rest];
};
