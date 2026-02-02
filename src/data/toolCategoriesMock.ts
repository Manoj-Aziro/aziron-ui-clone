export const MOCK_TOOL_CATEGORIES = [
  {
    category_name: 'postgres',
    display_name: 'Postgres',
    tool_count: 2,
    icon_base64:
      'data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHZpZXdCb3g9JzAgMCAzMiAzMic+PHJlY3Qgd2lkdGg9JzMyJyBoZWlnaHQ9JzMyJyByeD0nOCcgZmlsbD0nIzI1NjNlYicvPjxwYXRoIGQ9J00xMCAyMmgxMicgc3Ryb2tlPSd3aGl0ZScgc3Ryb2tlLXdpZHRoPScyJyBzdHJva2UtbGluZWNhcD0ncm91bmQnLz48cGF0aCBkPSdNMTIgMTBoOGE0IDQgMCAwIDEgNCA0djRIOHYtNGE0IDQgMCAwIDEgNC00eicgZmlsbD0nd2hpdGUnLz48L3N2Zz4=',
    tools: [
      {
        id: 'postgres-core',
        name: 'postgres_primary',
        version: '1.0.0',
        description: 'Connect and run SQL operations on PostgreSQL databases.',
        category: 'postgres',
        schema: {
          type: 'object',
          properties: {
            database: { type: 'string', description: 'Database name' },
            user: { type: 'string', description: 'Database user' },
            password: { type: 'string', description: 'Password', format: 'password' },
            host: { type: 'string', description: 'Hostname or IP address' },
            port: { type: 'integer', description: 'Port number', default: 5432 },
            ssl_enabled: { type: 'boolean', description: 'Require SSL connection' },
          },
          required: ['database', 'user', 'password', 'host', 'port'],
        },
      },
      {
        id: 'postgres-reporter',
        name: 'postgres_metrics',
        version: '1.1.0',
        description: 'Collects Postgres performance metrics.',
        category: 'postgres',
        schema: {
          type: 'object',
          properties: {
            database: { type: 'string', description: 'Database name' },
            user: { type: 'string', description: 'Database user' },
            password: { type: 'string', description: 'Password', format: 'password' },
            host: { type: 'string', description: 'Hostname or IP address' },
            port: { type: 'integer', description: 'Port number', default: 5432 },
            retention_days: {
              type: 'integer',
              description: 'How long to keep query metrics (days)',
            },
          },
          required: ['database', 'user', 'password', 'host', 'port'],
        },
      },
    ],
  },
  {
    category_name: 'mongodb',
    display_name: 'MongoDB',
    tool_count: 1,
    icon_base64:
      'data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHZpZXdCb3g9JzAgMCAzMiAzMic+PHJlY3Qgd2lkdGg9JzMyJyBoZWlnaHQ9JzMyJyByeD0nOCcgZmlsbD0nIzE1ODAzZCcvPjxwYXRoIGQ9J00xNiA2YzIuNSAzIDQgNi41IDQgOS44IDAgMy43LTEuNyA2LjYtNCAxMC4yLTIuMy0zLjYtNC02LjUtNC0xMC4yQzEyIDEyLjUgMTMuNSA5IDE2IDZ6JyBmaWxsPSd3aGl0ZScvPjwvc3ZnPg==',
    tools: [
      {
        id: 'mongo-core',
        name: 'mongo_connector',
        version: '2.0.0',
        description: 'Manage MongoDB collections, queries, and aggregations.',
        category: 'mongodb',
        schema: {
          type: 'object',
          properties: {
            uri: { type: 'string', description: 'MongoDB connection string' },
            database: { type: 'string', description: 'Database name' },
            atlas_format: {
              type: 'boolean',
              description: 'Use mongodb+srv connection string format',
            },
          },
          required: ['uri', 'database'],
        },
      },
    ],
  },
  {
    category_name: 'jira',
    display_name: 'Jira',
    tool_count: 1,
    icon_base64:
      'data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHZpZXdCb3g9JzAgMCAzMiAzMic+PHJlY3Qgd2lkdGg9JzMyJyBoZWlnaHQ9JzMyJyByeD0nOCcgZmlsbD0nIzFkNGVkOCcvPjxwYXRoIGQ9J00xMCAxMGgxMmwtNiAxMnonIGZpbGw9J3doaXRlJy8+PHBhdGggZD0nTTEzIDEwbDMgNi0zIDZIN3onIGZpbGw9JyNiZmRiZmUnLz48L3N2Zz4=',
    tools: [
      {
        id: 'jira-core',
        name: 'jira_service',
        version: '1.4.2',
        description: 'Create, update, and transition Jira issues.',
        category: 'jira',
        schema: {
          type: 'object',
          properties: {
            jira_url: { type: 'string', description: 'Base Jira URL' },
            jira_username: { type: 'string', description: 'Jira username or email' },
            jira_api_token: { type: 'string', description: 'API token or password' },
            project_key: { type: 'string', description: 'Default project key', default: 'OPS' },
          },
          required: ['jira_url', 'jira_username', 'jira_api_token'],
        },
      },
    ],
  },
  {
    category_name: 'execute_command',
    display_name: 'Execute Command',
    tool_count: 1,
    icon_base64:
      'data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHZpZXdCb3g9JzAgMCAzMiAzMic+PHJlY3Qgd2lkdGg9JzMyJyBoZWlnaHQ9JzMyJyByeD0nOCcgZmlsbD0nI2MwMjZkMycvPjxwYXRoIGQ9J004IDEybDYgNC02IDQnIHN0cm9rZT0nd2hpdGUnIHN0cm9rZS13aWR0aD0nMicgc3Ryb2tlLWxpbmVjYXA9J3JvdW5kJyBzdHJva2UtbGluZWpvaW49J3JvdW5kJy8+PHBhdGggZD0nTTE4IDIwaDYnIHN0cm9rZT0nI2Y1ZDBmZScgc3Ryb2tlLXdpZHRoPScyJyBzdHJva2UtbGluZWNhcD0ncm91bmQnLz48L3N2Zz4=',
    tools: [
      {
        id: 'remote-shell',
        name: 'remote_executor',
        version: '3.2.0',
        description: 'Run shell commands on remote infrastructure.',
        category: 'execute_command',
        schema: {
          type: 'object',
          properties: {
            host: { type: 'string', description: 'Remote host or IP' },
            auth_type: {
              type: 'string',
              description: 'Authentication type',
              enum: ['password', 'ssh_key'],
            },
            username: { type: 'string', description: 'SSH username' },
            password: { type: 'string', description: 'Password (if using password auth)' },
            port: { type: 'integer', description: 'SSH Port', default: 22 },
            use_sudo: { type: 'boolean', description: 'Run commands using sudo' },
          },
          required: ['host', 'auth_type', 'username', 'port'],
        },
      },
    ],
  },
];

export const MOCK_CATEGORY_RESPONSE = {
  categories: MOCK_TOOL_CATEGORIES,
  total: MOCK_TOOL_CATEGORIES.reduce((total, category) => total + category.tool_count, 0),
};
