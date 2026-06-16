import { describe, expect, it } from 'vitest';

import { PREDEFINED_CATEGORY_SCHEMAS } from '../tool-config-step-constant';

const SCHEMA_KEYS = Object.keys(PREDEFINED_CATEGORY_SCHEMAS);

describe('tool-config-step-constant', () => {
  it('exposes a default schema and known categories', () => {
    expect(SCHEMA_KEYS).toContain('_default');
    ['postgres', 'mongodb', 'jira', 'execute_command', 'adaptive_cards'].forEach((cat) => {
      expect(PREDEFINED_CATEGORY_SCHEMAS).toHaveProperty(cat);
    });
  });

  it.each(SCHEMA_KEYS)('schema "%s" is a valid object schema', (key) => {
    const schema = PREDEFINED_CATEGORY_SCHEMAS[key];
    expect(schema.type).toBe('object');
    expect(schema.properties).toBeTypeOf('object');
    expect(Object.keys(schema.properties).length).toBeGreaterThan(0);
    expect(Array.isArray(schema.required)).toBe(true);
  });

  it.each(SCHEMA_KEYS)('every required field in "%s" exists in properties', (key) => {
    const schema = PREDEFINED_CATEGORY_SCHEMAS[key];
    schema.required.forEach((reqKey) => {
      expect(schema.properties).toHaveProperty(reqKey);
    });
  });

  it.each(SCHEMA_KEYS)('every property in "%s" declares a type', (key) => {
    const schema = PREDEFINED_CATEGORY_SCHEMAS[key];
    Object.entries(schema.properties).forEach(([, prop]) => {
      expect(prop).toHaveProperty('type');
      expect(['string', 'integer', 'boolean', 'number']).toContain(prop.type);
      expect(prop).toHaveProperty('description');
    });
  });

  it('postgres schema declares default port and password format', () => {
    const pg = PREDEFINED_CATEGORY_SCHEMAS.postgres;
    expect(pg.properties.port.default).toBe(5432);
    expect(pg.properties.password.format).toBe('password');
    expect(pg.required).toEqual(['database', 'user', 'password', 'host', 'port']);
  });

  it('execute_command auth_type is an enum', () => {
    const auth = PREDEFINED_CATEGORY_SCHEMAS.execute_command.properties.auth_type;
    expect(auth.enum).toEqual(['password', 'ssh_key']);
  });

  it('adaptive_cards enables actions by default', () => {
    expect(PREDEFINED_CATEGORY_SCHEMAS.adaptive_cards.properties.enable_actions.default).toBe(true);
  });

  it('_default schema includes endpoint/api_key and timeout default', () => {
    const def = PREDEFINED_CATEGORY_SCHEMAS._default;
    expect(def.required).toEqual(['endpoint', 'api_key']);
    expect(def.properties.timeout.default).toBe(30);
    expect(def.properties.ssl_verify.default).toBe(true);
  });
});
