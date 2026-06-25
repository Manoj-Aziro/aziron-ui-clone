import { describe, expect, it } from 'vitest';

import {
  buildGeneratedAgentPayloadFromText,
  normalizeGeneratedAgentPayload,
} from '../generatedAgentPayload';

describe('generatedAgentPayload', () => {
  it('normalizes a fenced JSON API payload into a create-agent request', () => {
    const payload = buildGeneratedAgentPayloadFromText(`\`\`\`json
{
  "name": "Create Invoices",
  "description": "Creates invoices from project details.",
  "provider": "openai",
  "model": "gpt-4.1-mini",
  "config": {
    "system_prompt": "Create accurate invoices.",
    "allowed_tools": ["invoice_create"]
  }
}
\`\`\``);

    expect(payload).toMatchObject({
      name: 'Create Invoices',
      description: 'Creates invoices from project details.',
      provider: 'openai',
      model: 'gpt-4.1-mini',
      config: {
        system_prompt: 'Create accurate invoices.',
        allowed_tools: ['invoice_create'],
        mcp_tools_enabled: true,
      },
      status: 'active',
      visibility: 'private',
    });
  });

  it('accepts wizard-shaped output from the generator agent', () => {
    const payload = normalizeGeneratedAgentPayload({
      'agent-details': {
        name: 'Skill Builder',
        description: 'Builds reusable skill agents.',
        llmProvider: 'anthropic',
        llmModel: 'claude-sonnet',
        systemPrompt: 'Collect requirements and generate agent JSON.',
        temperature: 0.2,
        category: 'automation',
        useCase: 'agent_creation',
      },
      tools: {
        rawAllowedTools: ['github'],
        rawToolCategories: ['development'],
      },
      vector: {
        vectorDbIds: ['db-1'],
        collectionIds: ['col-1'],
      },
    });

    expect(payload).toMatchObject({
      name: 'Skill Builder',
      provider: 'anthropic',
      model: 'claude-sonnet',
      database_ids: ['db-1'],
      vectordb_collections: ['col-1'],
      metadata: {
        category: 'automation',
        use_case: 'agent_creation',
      },
      config: {
        system_prompt: 'Collect requirements and generate agent JSON.',
        allowed_tools: ['github'],
        tool_categories: ['development'],
      },
    });
  });

  it('returns null when required create-agent fields are missing', () => {
    expect(buildGeneratedAgentPayloadFromText('{"name":"Only a name"}')).toBeNull();
    expect(
      buildGeneratedAgentPayloadFromText('Ask me which database to connect first.')
    ).toBeNull();
  });
});
