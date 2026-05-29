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

export const createConversationId = () => {
  const cryptoInstance =
    typeof globalThis !== 'undefined' && globalThis.crypto ? globalThis.crypto : undefined;
  return cryptoInstance?.randomUUID
    ? cryptoInstance.randomUUID()
    : `conv_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
};
