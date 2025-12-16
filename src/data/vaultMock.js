export const MOCK_VAULT_DATA = [
  {
    id: 1,
    category: 'API',
    keyName: 'aws_access_key_id',
    value: 'AKIAIOSFODNN7EXAMPLE',
    referenceName: '{{aws_access_key_id}}',
    createdOn: '2025-01-12',
  },
  {
    id: 2,
    category: 'API',
    keyName: 'openai_api_key',
    value: 'sk-proj-1234567890abcdef',
    referenceName: '{{openai_api_key}}',
    createdOn: '2025-02-15',
  },
  {
    id: 3,
    category: 'DB',
    keyName: 'postgres_password',
    value: 'pg_secret_98765',
    referenceName: '{{postgres_password}}',
    createdOn: '2025-03-20',
  },
  {
    id: 4,
    category: 'API',
    keyName: 'stripe_secret_key',
    value: 'sk_test_51abcdef123456',
    referenceName: '{{stripe_secret_key}}',
    createdOn: '2025-04-10',
  },
  {
    id: 5,
    category: 'API',
    keyName: 'github_token',
    value: 'ghp_1234567890abcdefghij',
    referenceName: '{{github_token}}',
    createdOn: '2025-05-05',
  },
];

export const MOCK_VAULT_RESPONSE = {
  data: MOCK_VAULT_DATA,
  total: MOCK_VAULT_DATA.reduce((total, data) => total + data.tool_count, 0),
};
