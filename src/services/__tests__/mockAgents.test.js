import { describe, it, expect } from 'vitest';

import { MOCK_AGENTS } from '../mockAgents';

describe('mockAgents MOCK_AGENTS', () => {
  it('exports a non-empty array of agent objects', () => {
    expect(Array.isArray(MOCK_AGENTS)).toBe(true);
    expect(MOCK_AGENTS.length).toBeGreaterThan(0);
  });

  it('every agent has required identity and config fields', () => {
    for (const agent of MOCK_AGENTS) {
      expect(typeof agent.id).toBe('string');
      expect(agent.id.length).toBeGreaterThan(0);
      expect(typeof agent.name).toBe('string');
      expect(typeof agent.provider).toBe('string');
      expect(typeof agent.model).toBe('string');
      expect(agent.config).toBeTypeOf('object');
      expect(typeof agent.config.system_prompt).toBe('string');
      expect(typeof agent.config.mcp_tools_enabled).toBe('boolean');
      expect(agent.status).toBe('active');
      expect(['private', 'public']).toContain(agent.visibility);
      expect(typeof agent.max_iterations).toBe('number');
      expect(typeof agent.timeout).toBe('number');
      expect(typeof agent.retry_count).toBe('number');
    }
  });

  it('has unique agent ids', () => {
    const ids = MOCK_AGENTS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('includes at least one agent with mcp tools enabled and one without', () => {
    expect(MOCK_AGENTS.some((a) => a.config.mcp_tools_enabled === true)).toBe(true);
    expect(MOCK_AGENTS.some((a) => a.config.mcp_tools_enabled === false)).toBe(true);
  });

  it('includes an agent exposing quick_prompts', () => {
    const withPrompts = MOCK_AGENTS.find((a) => Array.isArray(a.config.quick_prompts));
    expect(withPrompts).toBeDefined();
    expect(withPrompts.config.quick_prompts.length).toBeGreaterThan(0);
    expect(withPrompts.config.quick_prompts[0]).toHaveProperty('label');
    expect(withPrompts.config.quick_prompts[0]).toHaveProperty('prompt');
  });
});
