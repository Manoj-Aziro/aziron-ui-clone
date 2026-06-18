import { describe, it, expect } from 'vitest';

import {
  NODE_LIBRARY,
  PULSE_ROLE_NODE_TYPES,
  PULSE_NODE_TYPE_TO_MODE,
  NODE_LIBRARY_MAP,
} from '../node-library.js';

describe('node-library NODE_LIBRARY', () => {
  it('is a non-empty array of node definitions', () => {
    expect(Array.isArray(NODE_LIBRARY)).toBe(true);
    expect(NODE_LIBRARY.length).toBeGreaterThan(0);
  });

  it('gives every definition a type, label, icon, category and description', () => {
    for (const def of NODE_LIBRARY) {
      expect(typeof def.type).toBe('string');
      expect(def.type.length).toBeGreaterThan(0);
      expect(typeof def.label).toBe('string');
      expect(def.label.length).toBeGreaterThan(0);
      // icon is a component (function) imported from @tabler/icons-react
      expect(def.icon).toBeDefined();
      expect(typeof def.category).toBe('string');
      expect(def.category.length).toBeGreaterThan(0);
      expect(typeof def.description).toBe('string');
      expect(def.description.length).toBeGreaterThan(0);
    }
  });

  it('has unique node types', () => {
    const types = NODE_LIBRARY.map((d) => d.type);
    expect(new Set(types).size).toBe(types.length);
  });

  it('includes the core flow nodes with expected starter/terminal flags', () => {
    const input = NODE_LIBRARY.find((d) => d.type === 'input');
    expect(input).toBeDefined();
    expect(input.isStarter).toBe(true);
    expect(input.isTerminal).toBe(false);
    expect(input.category).toBe('Flow');

    const output = NODE_LIBRARY.find((d) => d.type === 'output');
    expect(output).toBeDefined();
    expect(output.isStarter).toBe(false);
    expect(output.isTerminal).toBe(true);

    const trigger = NODE_LIBRARY.find((d) => d.type === 'trigger');
    expect(trigger).toBeDefined();
    expect(trigger.label).toBe('Trigger API');
    expect(trigger.isStarter).toBe(true);
  });

  it('exposes the machine learning category nodes', () => {
    const mlTypes = NODE_LIBRARY.filter((d) => d.category === 'Machine Learning').map(
      (d) => d.type
    );
    expect(mlTypes).toEqual(
      expect.arrayContaining([
        'ml_notebook_run',
        'ml_register_model',
        'ml_promote_model',
        'ml_load_registered_model',
        'ml_list_models',
      ])
    );
  });
});

describe('node-library PULSE_ROLE_NODE_TYPES', () => {
  it('contains exactly the node types that declare a pulseMode', () => {
    const expected = NODE_LIBRARY.filter((d) => d.pulseMode).map((d) => d.type);
    expect(PULSE_ROLE_NODE_TYPES).toEqual(expected);
  });

  it('includes the known pulse role node types and excludes non-pulse nodes', () => {
    expect(PULSE_ROLE_NODE_TYPES).toEqual(
      expect.arrayContaining([
        'pulse_architect',
        'pulse_coder',
        'pulse_qa',
        'pulse_reviewer',
        'pulse_rca',
      ])
    );
    expect(PULSE_ROLE_NODE_TYPES).not.toContain('input');
    expect(PULSE_ROLE_NODE_TYPES).not.toContain('agent');
  });
});

describe('node-library PULSE_NODE_TYPE_TO_MODE', () => {
  it('maps each pulse node type to its FusionX mode slug', () => {
    expect(PULSE_NODE_TYPE_TO_MODE).toEqual({
      pulse_architect: 'architect',
      pulse_coder: 'coder',
      pulse_qa: 'qa',
      pulse_reviewer: 'reviewer',
      pulse_rca: 'rca',
    });
  });

  it('omits node types without a pulseMode', () => {
    expect(PULSE_NODE_TYPE_TO_MODE).not.toHaveProperty('input');
    expect(PULSE_NODE_TYPE_TO_MODE).not.toHaveProperty('output');
    expect(PULSE_NODE_TYPE_TO_MODE).not.toHaveProperty('agent');
  });

  it('keeps the lookup keys in sync with PULSE_ROLE_NODE_TYPES', () => {
    expect(Object.keys(PULSE_NODE_TYPE_TO_MODE).sort()).toEqual([...PULSE_ROLE_NODE_TYPES].sort());
  });
});

describe('node-library NODE_LIBRARY_MAP', () => {
  it('keys every node definition by its type', () => {
    expect(Object.keys(NODE_LIBRARY_MAP).sort()).toEqual(NODE_LIBRARY.map((d) => d.type).sort());
  });

  it('defaults isStarter/isTerminal to false when not specified', () => {
    // agent has no isStarter/isTerminal in source -> should default to false
    expect(NODE_LIBRARY_MAP.agent.isStarter).toBe(false);
    expect(NODE_LIBRARY_MAP.agent.isTerminal).toBe(false);
  });

  it('preserves explicit isStarter/isTerminal flags from the source definition', () => {
    expect(NODE_LIBRARY_MAP.input.isStarter).toBe(true);
    expect(NODE_LIBRARY_MAP.input.isTerminal).toBe(false);
    expect(NODE_LIBRARY_MAP.output.isTerminal).toBe(true);
    expect(NODE_LIBRARY_MAP.output.isStarter).toBe(false);
    // rca-complete sets isTerminal true but no isStarter -> default false
    expect(NODE_LIBRARY_MAP['rca-complete'].isTerminal).toBe(true);
    expect(NODE_LIBRARY_MAP['rca-complete'].isStarter).toBe(false);
  });

  it('carries through the original fields (label, icon, category, description, pulseMode)', () => {
    const entry = NODE_LIBRARY_MAP.pulse_coder;
    expect(entry.label).toBe('Coder');
    expect(entry.category).toBe('Pulse Flow');
    expect(entry.pulseMode).toBe('coder');
    expect(entry.icon).toBeDefined();
    expect(typeof entry.description).toBe('string');
  });
});
