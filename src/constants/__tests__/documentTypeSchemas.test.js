import { describe, expect, it } from 'vitest';

import {
  DOCUMENT_TYPES,
  getDocumentTypeConfig,
  getSchemaForType,
  getSectionsForType,
  getExtractionKeys,
} from '../documentTypeSchemas';

const TYPE_VALUES = DOCUMENT_TYPES.map((t) => t.value);

describe('documentTypeSchemas', () => {
  it('DOCUMENT_TYPES is a populated list with required shape', () => {
    expect(Array.isArray(DOCUMENT_TYPES)).toBe(true);
    expect(DOCUMENT_TYPES.length).toBeGreaterThan(0);
    DOCUMENT_TYPES.forEach((type) => {
      expect(type).toHaveProperty('value');
      expect(type).toHaveProperty('id');
      expect(type).toHaveProperty('label');
      expect(type).toHaveProperty('displayLabel');
      expect(type).toHaveProperty('shortLabel');
      expect(type).toHaveProperty('description');
      expect(type.value).toBe(type.id);
    });
  });

  describe('getDocumentTypeConfig', () => {
    it.each(TYPE_VALUES)('returns config for known value %s', (value) => {
      const config = getDocumentTypeConfig(value);
      expect(config).not.toBeNull();
      expect(config.value).toBe(value);
    });

    it('matches by id as well as value', () => {
      const config = getDocumentTypeConfig(DOCUMENT_TYPES[0].id);
      expect(config).toEqual(DOCUMENT_TYPES[0]);
    });

    it.each([['UNKNOWN'], [''], [null], [undefined], [123]])(
      'returns null for unknown type %p',
      (input) => {
        expect(getDocumentTypeConfig(input)).toBeNull();
      }
    );
  });

  describe('getSchemaForType', () => {
    it.each(TYPE_VALUES)('returns merged schema (common + extras) for %s', (value) => {
      const schema = getSchemaForType(value);
      expect(Array.isArray(schema)).toBe(true);
      expect(schema.length).toBeGreaterThan(0);
      schema.forEach((field) => {
        expect(field).toHaveProperty('key');
        expect(field).toHaveProperty('label');
        expect(field).toHaveProperty('type');
        expect(field).toHaveProperty('section');
      });
    });

    it('returns only common fields for an unknown type', () => {
      const known = getSchemaForType('PO');
      const unknown = getSchemaForType('NOT_A_TYPE');
      // unknown has no extras, so fewer fields than at least one type with extras
      expect(unknown.length).toBeLessThan(known.length);
      // includes read-only extraction metadata common field
      expect(unknown.some((f) => f.readOnly)).toBe(true);
    });

    it.each([[null], [undefined]])('handles nullish input %p gracefully', (input) => {
      const schema = getSchemaForType(input);
      expect(Array.isArray(schema)).toBe(true);
      expect(schema.length).toBeGreaterThan(0);
    });
  });

  describe('getSectionsForType', () => {
    it.each(TYPE_VALUES)('returns unique sections for %s', (value) => {
      const sections = getSectionsForType(value);
      expect(Array.isArray(sections)).toBe(true);
      expect(new Set(sections).size).toBe(sections.length);
      expect(sections).toContain('Identity');
    });

    it('returns sections for unknown type (common only)', () => {
      const sections = getSectionsForType('NOPE');
      expect(sections).toContain('Extraction Metadata');
    });
  });

  describe('getExtractionKeys', () => {
    it.each(TYPE_VALUES)('returns only non-readOnly field keys for %s', (value) => {
      const keys = getExtractionKeys(value);
      const schema = getSchemaForType(value);
      const readOnlyKeys = schema.filter((f) => f.readOnly).map((f) => f.key);
      expect(keys.length).toBeGreaterThan(0);
      readOnlyKeys.forEach((roKey) => {
        expect(keys).not.toContain(roKey);
      });
    });

    it('excludes extraction metadata keys', () => {
      const keys = getExtractionKeys('PO');
      expect(keys).not.toContain('raw_extraction');
      expect(keys).not.toContain('extraction_confidence');
      expect(keys).toContain('document_number');
    });
  });
});
