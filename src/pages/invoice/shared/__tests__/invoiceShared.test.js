import { describe, expect, it } from 'vitest';

import {
  toTrimmedString,
  toIsoDateStart,
  toInputDate,
  toOptionalNumber,
  toOptionalDecimal,
} from '../formValueTransforms';
import { findEntityNameById, buildOptionList } from '../entityLookup';
import { normalizeEntityId, isValidInvoiceId, resolveInvoiceId } from '../invoiceIdentity';
import {
  getInvoiceBillingBook,
  getInvoiceCustomerName,
  getInvoiceMonthLabel,
  getInvoiceMonthValue,
  getInvoiceOutstandingAmount,
  getInvoiceProjectName,
  getInvoiceTeamName,
  getInvoiceTotalAmount,
} from '../invoicePresentation';
import {
  compactQueryParams,
  resetPaginationParams,
  normalizeDateRangeFilters,
} from '../queryParams';

describe('invoice shared helpers', () => {
  describe('formValueTransforms', () => {
    it('trims strings safely', () => {
      expect(toTrimmedString('  hello  ')).toBe('hello');
      expect(toTrimmedString(null)).toBe('');
    });

    it('converts date strings to ISO start values', () => {
      expect(toIsoDateStart('2026-03-11')).toBe('2026-03-11T00:00:00Z');
      expect(toIsoDateStart('')).toBeUndefined();
    });

    it('normalizes input dates', () => {
      expect(toInputDate('2026-03-11T00:00:00Z')).toBe('2026-03-11');
      expect(toInputDate(undefined)).toBe('');
    });

    it('parses optional numeric values', () => {
      expect(toOptionalNumber('25')).toBe(25);
      expect(toOptionalNumber('abc')).toBeUndefined();
      expect(toOptionalNumber('')).toBeUndefined();
    });

    it('parses optional decimal values', () => {
      expect(toOptionalDecimal('123.45', { maxFractionDigits: 2 })).toBe(123.45);
      expect(toOptionalDecimal('abc', { maxFractionDigits: 2 })).toBeUndefined();
      expect(toOptionalDecimal('', { maxFractionDigits: 2 })).toBeUndefined();
    });
  });

  describe('entityLookup', () => {
    const entities = [
      { id: '1', name: 'Acme' },
      { id: '2', name: 'Globex' },
    ];

    it('finds entity names by id', () => {
      expect(findEntityNameById(entities, '2')).toBe('Globex');
      expect(findEntityNameById(entities, '3')).toBe('Unknown');
      expect(findEntityNameById(entities, '3', '')).toBe('');
    });

    it('builds option lists', () => {
      expect(buildOptionList(entities)).toEqual([
        { value: '1', label: 'Acme' },
        { value: '2', label: 'Globex' },
      ]);
    });
  });

  describe('invoiceIdentity', () => {
    it('normalizes entity ids', () => {
      expect(normalizeEntityId(' INV-1 ')).toBe('INV-1');
      expect(normalizeEntityId('')).toBeNull();
      expect(normalizeEntityId('undefined')).toBeNull();
    });

    it('checks valid invoice ids', () => {
      expect(isValidInvoiceId('123')).toBe(true);
      expect(isValidInvoiceId(null)).toBe(false);
    });

    it('resolves invoice ids from supported payload shapes', () => {
      expect(resolveInvoiceId({ id: '123' })).toBe('123');
      expect(resolveInvoiceId({ invoice_id: '456' })).toBe('456');
      expect(resolveInvoiceId('789')).toBe('789');
      expect(resolveInvoiceId({ invoice_id: '' })).toBeNull();
    });
  });

  describe('queryParams', () => {
    it('compacts empty values while keeping valid falsy values', () => {
      expect(
        compactQueryParams({
          customer_id: '',
          min_days: 0,
          active: false,
          page: 1,
        })
      ).toEqual({
        min_days: 0,
        active: false,
        page: 1,
      });
    });

    it('resets pagination params with defaults', () => {
      expect(resetPaginationParams({ status: 'draft' })).toEqual({
        status: 'draft',
        page: 1,
        limit: 25,
      });
    });

    it('normalizes date range filters', () => {
      expect(
        normalizeDateRangeFilters({
          date_from: '2026-03-01',
          date_to: '',
          customer_id: '1',
        })
      ).toEqual({
        date_from: '2026-03-01',
        customer_id: '1',
      });
    });
  });

  describe('invoicePresentation', () => {
    const customers = [
      {
        id: 'cust-1',
        name: 'Acme Corp',
        billing_book: 'India Billing',
        team_category: 'Digital',
      },
    ];
    const projects = [{ id: 'proj-1', name: 'Platform Revamp' }];

    it('prefers nested customer and project names from invoice payloads', () => {
      expect(
        getInvoiceCustomerName(
          {
            customer_id: 'cust-1',
            customer: { name: 'Nested Customer' },
          },
          customers
        )
      ).toBe('Nested Customer');
      expect(
        getInvoiceProjectName(
          {
            project_id: 'proj-1',
            project: { name: 'Nested Project' },
          },
          projects
        )
      ).toBe('Nested Project');
    });

    it('reads billing book and team from invoice payload fields used by the detail page', () => {
      const invoice = {
        customer_id: 'cust-1',
        billing_book: 'Aziro India',
        team_category: 'Digital',
      };

      expect(getInvoiceBillingBook(invoice, customers)).toBe('Aziro India');
      expect(getInvoiceTeamName(invoice, customers)).toBe('Digital');
    });

    it('falls back to nested and matched customer metadata for billing book and team', () => {
      const invoice = {
        customer_id: 'cust-1',
        customer: {
          billing_book: 'Nested Billing',
          team_category: 'Nested Team',
        },
      };

      expect(getInvoiceBillingBook(invoice, customers)).toBe('Nested Billing');
      expect(getInvoiceTeamName(invoice, customers)).toBe('Nested Team');
      expect(getInvoiceBillingBook({ customer_id: 'cust-1' }, customers)).toBe('India Billing');
      expect(getInvoiceTeamName({ customer_id: 'cust-1' }, customers)).toBe('Digital');
    });

    it('normalizes month and year payloads for report filters and display', () => {
      const invoice = { month: 'February', year: 2025 };
      expect(getInvoiceMonthValue(invoice)).toBe('2025-02');
      expect(getInvoiceMonthLabel(invoice)).toBe('February 2025');
    });

    it('falls back to legacy amount aliases safely', () => {
      const invoice = {
        total_invoice_value: 1250,
        outstanding: 600,
      };
      expect(getInvoiceTotalAmount(invoice)).toBe(1250);
      expect(getInvoiceOutstandingAmount(invoice)).toBe(600);
    });
  });
});
