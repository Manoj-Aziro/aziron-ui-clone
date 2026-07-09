/**
 * Resolve the database ids configured on an agent.
 *
 * An agent's databases are its `vectordb_collections`; `database_ids` / `database_id`
 * are kept as fallbacks for other agent shapes.
 */
export const getAgentDatabaseIds = (agent) => {
  if (Array.isArray(agent?.vectordb_collections) && agent.vectordb_collections.length > 0) {
    return agent.vectordb_collections.map(String);
  }
  if (Array.isArray(agent?.database_ids) && agent.database_ids.length > 0) {
    return agent.database_ids.map(String);
  }
  if (agent?.database_id) {
    return [String(agent.database_id)];
  }
  return [];
};

/**
 * Whether a dashboard database option belongs to the selected agent. The agent's ids
 * (its `vectordb_collections`) may reference the database directly or a collection
 * nested inside its `collections`.
 */
export const agentOwnsDatabaseOption = (option, agentIds) => {
  const ids = agentIds instanceof Set ? agentIds : new Set(agentIds || []);
  if (ids.size === 0 || !option) {
    return false;
  }
  if (ids.has(option.id)) {
    return true;
  }
  const collections = Array.isArray(option.collections) ? option.collections : [];
  return collections.some((collection) => {
    const collectionId = typeof collection === 'string' ? collection : collection?.id;
    const collectionName = typeof collection === 'string' ? collection : collection?.name;
    return (collectionId && ids.has(collectionId)) || (collectionName && ids.has(collectionName));
  });
};
