/**
 * Plug-and-play payload building for prompt enhancement.
 *
 * Each chat surface (dashboard, agents, flows, knowledge hub, …) composes the
 * metadata it wants to send by combining the named "parts" below. To stop
 * sending a piece of metadata, simply leave its part out of the compose call —
 * e.g. omit `toolsPart(...)` to not send tool configuration.
 *
 *   const metadata = composeEnhancePayload(
 *     modelPart({ provider, model }),
 *     webSearchPart(webSearchEnabled),
 *     databasePart({ databaseId, vectordbCollections }),
 *     // toolsPart({ toolCategories, allowedTools }), // <- unplugged
 *   );
 */

const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const deepMerge = (target, source) => {
  const result = { ...target };
  Object.entries(source).forEach(([key, value]) => {
    if (isPlainObject(value) && isPlainObject(result[key])) {
      result[key] = deepMerge(result[key], value);
    } else {
      result[key] = value;
    }
  });
  return result;
};

/**
 * Merge any number of payload parts into a single metadata object.
 * Falsy parts are skipped so callers can do `condition && somePart(...)`.
 */
export function composeEnhancePayload(...parts) {
  return parts.filter(isPlainObject).reduce((acc, part) => deepMerge(acc, part), {});
}

/* ── Named parts ──────────────────────────────────────────────────────────── */

export const modelPart = ({ provider = '', model = '' } = {}) => ({
  provider: typeof provider === 'string' ? provider.trim() : '',
  model: model || '',
});

export const webSearchPart = (enabled = false) => ({
  web_search_enabled: Boolean(enabled),
  config: { web_search_enabled: Boolean(enabled) },
});

export const toolsPart = ({ toolCategories = [], allowedTools = [] } = {}) => {
  const categories = (Array.isArray(toolCategories) ? toolCategories : [])
    .map((category) => (typeof category === 'string' ? category.trim() : ''))
    .filter(Boolean);
  const tools = (Array.isArray(allowedTools) ? allowedTools : [])
    .map((tool) => (typeof tool === 'string' ? tool.trim() : ''))
    .filter(Boolean);

  const part = {
    config: {
      mcp_tools_enabled: categories.length > 0 || tools.length > 0,
      tool_categories: categories,
    },
  };
  if (tools.length > 0) {
    part.config.allowed_tools = tools;
  }
  return part;
};

export const databasePart = ({ databaseId = '', vectordbCollections = [] } = {}) => {
  const part = {};
  const id = typeof databaseId === 'string' ? databaseId.trim() : databaseId;
  if (id) {
    part.database_id = id;
  }
  if (Array.isArray(vectordbCollections) && vectordbCollections.length > 0) {
    part.vectordb_collections = vectordbCollections;
  }
  return part;
};

/**
 * Context describing the attached agent / skills so the enhancer can tailor the
 * rewritten prompt to how it will actually be used. It is emitted under the
 * dedicated `enhancement_context` key, which `enhancePrompt` weaves into the
 * instruction message (rather than forwarding it as a raw backend field).
 * Returns `{}` when nothing is attached, so composing it is always safe.
 */
export const attachmentContextPart = ({ agent = null, skills = [] } = {}) => {
  const trim = (value) => (typeof value === 'string' ? value.trim() : '');
  const lines = [];

  const agentName = trim(agent?.name);
  if (agentName) {
    const systemPrompt = trim(agent?.config?.system_prompt || agent?.system_prompt);
    const fields = [agentName, trim(agent?.description), systemPrompt].filter(Boolean);
    lines.push(`Selected agent context: ${fields.join(', ')}`);
  }

  const skillFields = (Array.isArray(skills) ? skills : [])
    .map((skill) => {
      const name = trim(skill?.name);
      if (!name) return '';
      const tags = Array.isArray(skill?.tags) ? skill.tags.filter(Boolean).join(', ') : '';
      const category = trim(skill?.category) || tags;
      return [name, trim(skill?.description), category].filter(Boolean).join(', ');
    })
    .filter(Boolean);
  if (skillFields.length > 0) {
    lines.push(`Selected skill(s) context: ${skillFields.join('; ')}`);
  }

  if (lines.length === 0) {
    return {};
  }
  return { enhancement_context: lines.join('\n') };
};

/** Escape hatch for surface-specific fields that don't have a named part yet. */
export const customPart = (fields = {}) => (isPlainObject(fields) ? fields : {});
