export const PREDEFINED_CATEGORY_SCHEMAS = {
  postgres: {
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
  mongodb: {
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
  jira: {
    type: 'object',
    properties: {
      jira_url: { type: 'string', description: 'Base Jira URL' },
      jira_username: { type: 'string', description: 'Jira username or email' },
      jira_api_token: { type: 'string', description: 'API token or password' },
      project_key: { type: 'string', description: 'Default project key', default: 'OPS' },
    },
    required: ['jira_url', 'jira_username', 'jira_api_token'],
  },
  execute_command: {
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
  adaptive_cards: {
    type: 'object',
    properties: {
      api_endpoint: { type: 'string', description: 'API endpoint URL' },
      api_key: { type: 'string', description: 'Authentication API key' },
      template_id: { type: 'string', description: 'Optional template identifier' },
      enable_actions: {
        type: 'boolean',
        description: 'Allow interactive actions in cards',
        default: true,
      },
    },
    required: ['api_endpoint', 'api_key'],
  },
  // Default schema for unknown categories
  _default: {
    type: 'object',
    properties: {
      endpoint: { type: 'string', description: 'API endpoint or connection URL' },
      api_key: { type: 'string', description: 'Authentication key or token' },
      username: { type: 'string', description: 'Optional username' },
      password: { type: 'string', description: 'Optional password' },
      timeout: { type: 'integer', description: 'Timeout in seconds', default: 30 },
      ssl_verify: {
        type: 'boolean',
        description: 'Verify SSL certificates',
        default: true,
      },
    },
    required: ['endpoint', 'api_key'],
  },
};
