import { describe, it, expect } from 'vitest';

import {
  normalizeEnrollmentDraft,
  toEnrollmentPayload,
  getSelfDetailsFromPrefill,
  pickSubmittedEnrollment,
  getSumInsuredAmountFromPrefill,
  buildSubmittedViewFromMy,
  toSubmittedEnrollmentViewModel,
} from '../apiAdapters';

describe('apiAdapters', () => {
  describe('normalizeEnrollmentDraft', () => {
    it('defaults missing fields', () => {
      expect(normalizeEnrollmentDraft(undefined)).toEqual({
        selectedCoverage: '',
        familyMembers: [],
      });
    });

    it('keeps provided arrays/values', () => {
      const draft = { selectedCoverage: 'cov-1', familyMembers: [{ id: 'm1' }] };
      expect(normalizeEnrollmentDraft(draft)).toEqual(draft);
    });

    it('coerces non-array familyMembers to []', () => {
      expect(normalizeEnrollmentDraft({ familyMembers: 'nope' }).familyMembers).toEqual([]);
    });
  });

  describe('toEnrollmentPayload', () => {
    it('maps members into dependents and serializes the date', () => {
      const submittedAt = new Date('2026-06-15T00:00:00Z');
      const payload = toEnrollmentPayload({
        selectedCoverage: 'cov-1',
        familyMembers: [
          { relation: 'Father', name: 'Dad', dob: '1960-01-01', age: 66, gender: 'Male' },
        ],
        submittedAt,
      });

      expect(payload.selectedCoverage).toBe('cov-1');
      expect(payload.submittedAt).toBe(submittedAt.toISOString());
      expect(payload.dependents).toEqual([
        { relation: 'Father', name: 'Dad', dob: '1960-01-01', age: 66, gender: 'Male' },
      ]);
    });
  });

  describe('getSelfDetailsFromPrefill', () => {
    it('builds full name, mobile, formatted dob and age', () => {
      const result = getSelfDetailsFromPrefill({
        mobile: '9999999999',
        user_data: {
          first_name: 'jane',
          last_name: 'doe',
          date_of_birth: '1990-05-10',
          gender: 'female',
        },
      });

      expect(result.name).toBe('jane doe');
      expect(result.mobile).toBe('9999999999');
      expect(result.dob).toMatch(/1990/);
      expect(typeof result.age).toBe('number');
      expect(result.gender).toBe('female');
    });

    it('returns blank/dash defaults when prefill is empty', () => {
      const result = getSelfDetailsFromPrefill(undefined);
      expect(result.name).toBe('');
      expect(result.dob).toBe('');
      expect(result.age).toBe(null);
      expect(result.gender).toBe('-');
    });

    it('returns empty dob for invalid date string', () => {
      const result = getSelfDetailsFromPrefill({ user_data: { date_of_birth: 'not-a-date' } });
      expect(result.dob).toBe('');
      expect(result.age).toBe(null);
    });
  });

  describe('pickSubmittedEnrollment', () => {
    it('prefers a submitted enrollment from the array', () => {
      const payload = {
        enrollments: [
          { id: 'a', status: 'draft' },
          { id: 'b', status: 'Submitted' },
        ],
      };
      expect(pickSubmittedEnrollment(payload).id).toBe('b');
    });

    it('falls back to the first enrollment when none submitted', () => {
      const payload = { enrollments: [{ id: 'a', status: 'draft' }] };
      expect(pickSubmittedEnrollment(payload).id).toBe('a');
    });

    it('returns the nested enrollment object', () => {
      const payload = { enrollment: { id: 'x' } };
      expect(pickSubmittedEnrollment(payload).id).toBe('x');
    });

    it('returns the payload itself when it has an id', () => {
      expect(pickSubmittedEnrollment({ id: 'self' }).id).toBe('self');
    });

    it('returns null when nothing matches', () => {
      expect(pickSubmittedEnrollment({})).toBe(null);
      expect(pickSubmittedEnrollment(null)).toBe(null);
    });
  });

  describe('getSumInsuredAmountFromPrefill', () => {
    it('returns the matching option amount', () => {
      const prefill = { sum_insured_options: [{ id: 'c1', amount: 500000 }] };
      expect(getSumInsuredAmountFromPrefill(prefill, 'c1')).toBe(500000);
    });

    it('returns null on missing coverage id or prefill', () => {
      expect(getSumInsuredAmountFromPrefill(null, 'c1')).toBe(null);
      expect(getSumInsuredAmountFromPrefill({}, '')).toBe(null);
    });

    it('returns null when option not found', () => {
      expect(getSumInsuredAmountFromPrefill({ sum_insured_options: [] }, 'c1')).toBe(null);
    });
  });

  describe('buildSubmittedViewFromMy', () => {
    it('builds a complete view model from nested enrollment dependents', () => {
      const result = buildSubmittedViewFromMy({
        myPayload: {
          enrollments: [
            {
              id: 'enr-1',
              status: 'submitted',
              submitted_at: '2026-06-10',
              total_premium: 4200,
              sum_insured_amount: 500000,
              policy_start_date: '2026-07-01',
              policy_end_date: '2027-06-30',
              policy: { name: 'Plan A' },
              enrollment_dependents: [
                {
                  dependent: {
                    id: 'd1',
                    name: 'kid one',
                    relationship: 'son',
                    date_of_birth: '2015-01-01',
                    gender: 'male',
                  },
                },
              ],
            },
          ],
        },
        selectedCoverage: 'c1',
        familyMembers: [],
        submittedAt: '2026-06-10',
        selfDetails: { name: 'Self Person', dob: 'Jun 01, 1990', gender: 'female' },
        policyData: { policy: { name: 'Provider Co' } },
        prefillData: {},
      });

      expect(result.referenceId).toBe('enr-1');
      expect(result.members[0].relation).toBe('Employee (Self)');
      expect(result.members[1].relation).toBe('Son');
      expect(result.coverageAmount).toContain('5,00,000');
      expect(result.validity).toMatch(/Till/);
      expect(result.plan).toBe('Plan A');
    });

    it('falls back to defaults when enrollment is empty', () => {
      const result = buildSubmittedViewFromMy({
        myPayload: {},
        selectedCoverage: '',
        familyMembers: [{ name: 'Fallback', relation: 'wife', dob: '1992-01-01' }],
        submittedAt: '2026-06-10',
        selfDetails: {},
        policyData: {},
        prefillData: {},
      });

      expect(result.referenceId).toMatch(/^INS-/);
      expect(result.coverageAmount).toBe('-');
      expect(result.validity).toBe('-');
      expect(result.provider).toBe('-');
      expect(result.members[0].name).toBe('Employee');
    });

    it('uses dependents array when no nested dependents present', () => {
      const result = buildSubmittedViewFromMy({
        myPayload: {
          enrollment: {
            id: 'e2',
            dependents: [{ name: 'Dep', relationship: 'father', date_of_birth: '1960-02-02' }],
          },
        },
        selectedCoverage: 'c1',
        familyMembers: [],
        submittedAt: '2026-06-10',
        selfDetails: {},
        policyData: { coverageOptions: [{ id: 'c1', amount: 300000 }] },
        prefillData: {},
      });

      expect(result.members[1].relation).toBe('Father');
      expect(result.coverageAmount).toContain('3,00,000');
    });
  });

  describe('toSubmittedEnrollmentViewModel', () => {
    it('builds a view model with self + family members', () => {
      const result = toSubmittedEnrollmentViewModel({
        familyMembers: [{ id: 'm1', name: 'Spouse', relation: 'wife' }],
        submittedAt: new Date('2026-06-15T00:00:00Z'),
        referenceId: 'REF-1',
        provider: 'Provider',
        validity: 'Till 2027',
        plan: 'Floater',
        selfDetails: { name: 'Self' },
      });

      expect(result.referenceId).toBe('REF-1');
      expect(result.members).toHaveLength(2);
      expect(result.members[0].relation).toBe('Employee (Self)');
      expect(result.provider).toBe('Provider');
    });

    it('generates a reference id and dash defaults when fields omitted', () => {
      const result = toSubmittedEnrollmentViewModel({
        familyMembers: [],
        submittedAt: new Date('2026-06-15T00:00:00Z'),
        selfDetails: {},
      });

      expect(result.referenceId).toMatch(/^INS-/);
      expect(result.provider).toBe('-');
      expect(result.validity).toBe('-');
      expect(result.plan).toBe('-');
      expect(result.members[0].name).toBe('-');
    });
  });
});
