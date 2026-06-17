import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import {
  normalizeEnrollmentDraft,
  toEnrollmentPayload,
  getSelfDetailsFromPrefill,
  pickSubmittedEnrollment,
  getSumInsuredAmountFromPrefill,
  buildSubmittedViewFromMy,
  toSubmittedEnrollmentViewModel,
} from '../apiAdapters';

describe('normalizeEnrollmentDraft', () => {
  it('returns normalized values for a complete draft', () => {
    const members = [{ relation: 'father', name: 'A' }];
    const result = normalizeEnrollmentDraft({
      selectedCoverage: 'cov-1',
      familyMembers: members,
    });
    expect(result).toEqual({ selectedCoverage: 'cov-1', familyMembers: members });
  });

  it('falls back to empty defaults for null/undefined', () => {
    expect(normalizeEnrollmentDraft(null)).toEqual({
      selectedCoverage: '',
      familyMembers: [],
    });
    expect(normalizeEnrollmentDraft(undefined)).toEqual({
      selectedCoverage: '',
      familyMembers: [],
    });
  });

  it('coerces non-array familyMembers to an empty array', () => {
    const result = normalizeEnrollmentDraft({
      selectedCoverage: 'x',
      familyMembers: 'not-an-array',
    });
    expect(result.familyMembers).toEqual([]);
    expect(result.selectedCoverage).toBe('x');
  });
});

describe('toEnrollmentPayload', () => {
  it('serializes submittedAt and maps dependents', () => {
    const submittedAt = new Date('2024-01-15T10:00:00.000Z');
    const payload = toEnrollmentPayload({
      selectedCoverage: 'cov-9',
      submittedAt,
      familyMembers: [
        {
          relation: 'father',
          name: 'Dad',
          dob: '1960-01-01',
          age: 64,
          gender: 'Male',
          extra: 'ignored',
        },
      ],
    });

    expect(payload.selectedCoverage).toBe('cov-9');
    expect(payload.submittedAt).toBe('2024-01-15T10:00:00.000Z');
    expect(payload.dependents).toEqual([
      {
        relation: 'father',
        name: 'Dad',
        dob: '1960-01-01',
        age: 64,
        gender: 'Male',
      },
    ]);
    // extra props not carried over
    expect(payload.dependents[0]).not.toHaveProperty('extra');
  });

  it('handles an empty members list', () => {
    const submittedAt = new Date('2024-02-01T00:00:00.000Z');
    const payload = toEnrollmentPayload({
      selectedCoverage: '',
      submittedAt,
      familyMembers: [],
    });
    expect(payload.dependents).toEqual([]);
  });
});

describe('getSelfDetailsFromPrefill', () => {
  it('builds full name, mobile, dob and age from user_data', () => {
    const result = getSelfDetailsFromPrefill({
      user_data: {
        first_name: '  John ',
        last_name: ' Doe ',
        date_of_birth: '2000-01-01',
        gender: 'male',
        mobile: '9999',
      },
    });
    expect(result.name).toBe('John Doe');
    expect(result.gender).toBe('male');
    expect(result.mobile).toBe('9999');
    // dob should be a formatted UI date for a valid date
    expect(result.dob).not.toBe('');
    expect(typeof result.age).toBe('number');
    expect(result.age).toBeGreaterThanOrEqual(0);
  });

  it('prefers top-level mobile over user_data mobile', () => {
    const result = getSelfDetailsFromPrefill({
      mobile: '1111',
      user_data: { mobile: '2222' },
    });
    expect(result.mobile).toBe('1111');
  });

  it('returns sensible defaults when prefill is empty', () => {
    const result = getSelfDetailsFromPrefill({});
    expect(result).toEqual({
      name: '',
      mobile: '',
      dob: '',
      age: null,
      gender: '-',
    });
  });

  it('returns defaults when prefill is null/undefined', () => {
    const result = getSelfDetailsFromPrefill(null);
    expect(result.name).toBe('');
    expect(result.gender).toBe('-');
    expect(result.age).toBeNull();
  });

  it('returns empty dob/null age for an invalid date_of_birth', () => {
    const result = getSelfDetailsFromPrefill({
      user_data: { first_name: 'A', date_of_birth: 'not-a-date' },
    });
    expect(result.dob).toBe('');
    expect(result.age).toBeNull();
    expect(result.name).toBe('A');
  });

  it('handles only first name (filter Boolean join)', () => {
    const result = getSelfDetailsFromPrefill({
      user_data: { first_name: 'Solo', last_name: '' },
    });
    expect(result.name).toBe('Solo');
  });

  it('subtracts a year when birthday has not yet occurred this year', () => {
    // Freeze "today" to mid-year so we can deterministically test the age branch.
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2024-06-15T12:00:00.000Z'));

    // Birthday later in the year (December) -> not yet had birthday -> age reduced
    const future = getSelfDetailsFromPrefill({
      user_data: { date_of_birth: '2000-12-31' },
    });
    expect(future.age).toBe(23);

    // Birthday earlier in the year (January) -> already had birthday this year
    const past = getSelfDetailsFromPrefill({
      user_data: { date_of_birth: '2000-01-01' },
    });
    expect(past.age).toBe(24);

    // Same month, day later in month -> not yet had birthday
    const sameMonthLater = getSelfDetailsFromPrefill({
      user_data: { date_of_birth: '2000-06-20' },
    });
    expect(sameMonthLater.age).toBe(23);

    vi.useRealTimers();
  });

  it('returns null age for a future date of birth (negative years)', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2024-06-15T12:00:00.000Z'));
    const result = getSelfDetailsFromPrefill({
      user_data: { date_of_birth: '2099-01-01' },
    });
    expect(result.age).toBeNull();
    vi.useRealTimers();
  });
});

describe('pickSubmittedEnrollment', () => {
  it('returns the enrollment with status "submitted" from an array', () => {
    const submitted = { id: 's1', status: 'SUBMITTED' };
    const result = pickSubmittedEnrollment({
      enrollments: [{ id: 'd1', status: 'draft' }, submitted],
    });
    expect(result).toBe(submitted);
  });

  it('falls back to the first enrollment when none are submitted', () => {
    const first = { id: 'a', status: 'draft' };
    const result = pickSubmittedEnrollment({
      enrollments: [first, { id: 'b', status: 'pending' }],
    });
    expect(result).toBe(first);
  });

  it('returns the single enrollment object when enrollments is empty/missing', () => {
    const enrollment = { id: 'only' };
    expect(pickSubmittedEnrollment({ enrollment })).toBe(enrollment);
  });

  it('ignores non-object enrollment field', () => {
    // enrollment is not an object, payload has no id -> null
    expect(pickSubmittedEnrollment({ enrollment: 'nope' })).toBeNull();
  });

  it('returns payload itself when it has an id', () => {
    const payload = { id: 'top-level' };
    expect(pickSubmittedEnrollment(payload)).toBe(payload);
  });

  it('returns null for an empty enrollments array with no id', () => {
    expect(pickSubmittedEnrollment({ enrollments: [] })).toBeNull();
  });

  it('returns null for null/undefined/empty payload', () => {
    expect(pickSubmittedEnrollment(null)).toBeNull();
    expect(pickSubmittedEnrollment(undefined)).toBeNull();
    expect(pickSubmittedEnrollment({})).toBeNull();
  });
});

describe('getSumInsuredAmountFromPrefill', () => {
  it('returns null when coverageId is missing', () => {
    expect(getSumInsuredAmountFromPrefill({ sum_insured_options: [] }, null)).toBeNull();
  });

  it('returns null when prefillData is missing', () => {
    expect(getSumInsuredAmountFromPrefill(null, 'cov-1')).toBeNull();
  });

  it('returns the matched option amount', () => {
    const prefill = {
      sum_insured_options: [
        { id: 'a', amount: 100 },
        { id: 'cov-1', amount: 500000 },
      ],
    };
    expect(getSumInsuredAmountFromPrefill(prefill, 'cov-1')).toBe(500000);
  });

  it('returns null when no option matches', () => {
    const prefill = { sum_insured_options: [{ id: 'a', amount: 100 }] };
    expect(getSumInsuredAmountFromPrefill(prefill, 'missing')).toBeNull();
  });

  it('returns null when sum_insured_options is absent', () => {
    expect(getSumInsuredAmountFromPrefill({}, 'cov-1')).toBeNull();
  });
});

describe('buildSubmittedViewFromMy', () => {
  it('builds a full view model from nested enrollment_dependents', () => {
    const view = buildSubmittedViewFromMy({
      myPayload: {
        enrollments: [
          {
            id: 'enr-1',
            status: 'submitted',
            self_sum_insured_id: 'cov-1',
            sum_insured_amount: 750000,
            total_premium: 12000,
            submitted_at: '2024-03-01',
            policy_start_date: '2024-04-01',
            policy_end_date: '2025-03-31',
            policy: { name: 'Gold Plan' },
            enrollment_dependents: [
              {
                dependent: {
                  id: 'dep-1',
                  name: ' jane doe ',
                  relationship: 'wife',
                  date_of_birth: '1990-05-05',
                  gender: 'female',
                },
              },
            ],
          },
        ],
      },
      selectedCoverage: 'fallback-cov',
      familyMembers: [],
      submittedAt: new Date('2024-03-01T00:00:00.000Z'),
      selfDetails: { name: 'John', dob: 'Jan 01, 2000', gender: 'male' },
      policyData: { policy: { name: 'Provider Co' }, coverageOptions: [] },
      prefillData: {},
    });

    expect(view.referenceId).toBe('enr-1');
    expect(view.premium).toContain('12,000');
    expect(view.coverageAmount).toContain('7,50,000');
    expect(view.provider).toBe('Provider Co');
    expect(view.plan).toBe('Gold Plan');
    expect(view.validity).toContain('Till');
    // self member + 1 dependent
    expect(view.members).toHaveLength(2);
    expect(view.members[0]).toMatchObject({
      id: 'self-member',
      name: 'John',
      relation: 'Employee (Self)',
    });
    expect(view.members[1]).toMatchObject({
      id: 'dep-1',
      name: 'jane doe',
      relation: 'Wife', // title cased
      gender: 'female',
    });
  });

  it('uses dependents array when nested enrollment_dependents is absent', () => {
    const view = buildSubmittedViewFromMy({
      myPayload: {
        enrollment: {
          id: 'enr-2',
          dependents: [{ name: 'Kid', relation: 'son', gender: 'Male' }],
        },
      },
      selectedCoverage: 'c',
      familyMembers: [],
      submittedAt: new Date('2024-01-01'),
      selfDetails: {},
      policyData: {},
      prefillData: {},
    });
    expect(view.members).toHaveLength(2);
    expect(view.members[1].name).toBe('Kid');
    expect(view.members[1].relation).toBe('Son');
    // member with no id gets generated id `${relation||'member'}-${index}`
    expect(view.members[1].id).toBe('son-0');
  });

  it('falls back to provided familyMembers when enrollment has no dependents', () => {
    const view = buildSubmittedViewFromMy({
      myPayload: { id: 'enr-3' },
      selectedCoverage: 'c',
      familyMembers: [{ name: 'Fallback', relation: '' }],
      submittedAt: new Date('2024-01-01'),
      selfDetails: {},
      policyData: {},
      prefillData: {},
    });
    expect(view.members).toHaveLength(2);
    expect(view.members[1].name).toBe('Fallback');
    // empty relation -> '-' and generated id uses 'member'
    expect(view.members[1].relation).toBe('-');
    expect(view.members[1].id).toBe('member-0');
  });

  it('applies defaults when enrollment cannot be picked (empty object)', () => {
    const before = Date.now();
    const view = buildSubmittedViewFromMy({
      myPayload: null,
      selectedCoverage: 'cov-x',
      familyMembers: [],
      submittedAt: new Date('2024-05-05T00:00:00.000Z'),
      selfDetails: undefined,
      policyData: undefined,
      prefillData: undefined,
    });
    const after = Date.now();

    expect(view.referenceId).toMatch(/^INS-\d+$/);
    const refNum = Number(view.referenceId.replace('INS-', ''));
    expect(refNum).toBeGreaterThanOrEqual(before);
    expect(refNum).toBeLessThanOrEqual(after);

    // no enrollment submitted_at -> falls back to formatted submittedAt
    expect(view.submittedOn).not.toBe('');
    expect(view.premium).toBe('₹0'); // total_premium undefined -> 0
    expect(view.coverageAmount).toBe('-'); // coverageAmountValue 0 -> '-'
    expect(view.provider).toBe('-');
    expect(view.plan).toBe('-');
    expect(view.validity).toBe('-');
    expect(view.policyStartDate).toBe('');
    // default self member name when selfDetails missing
    expect(view.members[0].name).toBe('Employee');
    expect(view.members).toHaveLength(1);
  });

  it('resolves coverage amount from prefill sum_insured_options', () => {
    const view = buildSubmittedViewFromMy({
      myPayload: { id: 'enr-4', sum_insured_id: 'pf-1' },
      selectedCoverage: 'unused',
      familyMembers: [],
      submittedAt: new Date('2024-01-01'),
      selfDetails: {},
      policyData: {},
      prefillData: { sum_insured_options: [{ id: 'pf-1', amount: 300000 }] },
    });
    expect(view.coverageAmount).toContain('3,00,000');
  });

  it('resolves coverage amount from policyData.coverageOptions', () => {
    const view = buildSubmittedViewFromMy({
      myPayload: { id: 'enr-5' }, // no self_sum_insured_id/sum_insured_id -> uses selectedCoverage
      selectedCoverage: 'po-1',
      familyMembers: [],
      submittedAt: new Date('2024-01-01'),
      selfDetails: {},
      policyData: { coverageOptions: [{ id: 'po-1', amount: 250000 }] },
      prefillData: {},
    });
    expect(view.coverageAmount).toContain('2,50,000');
  });

  it('uses coverage_amount when sum_insured_amount is absent', () => {
    const view = buildSubmittedViewFromMy({
      myPayload: { id: 'enr-6', coverage_amount: 99999 },
      selectedCoverage: 'c',
      familyMembers: [],
      submittedAt: new Date('2024-01-01'),
      selfDetails: {},
      policyData: {},
      prefillData: {},
    });
    expect(view.coverageAmount).toContain('99,999');
  });

  it('filters out falsy nested dependents and handles missing dependent wrapper', () => {
    const view = buildSubmittedViewFromMy({
      myPayload: {
        enrollment: {
          id: 'enr-7',
          enrollment_dependents: [
            null, // filtered out
            { dependent: null }, // item.dependent null -> falls back to item -> truthy item kept
            { name: 'Direct', relation: 'father' }, // no .dependent -> item used
          ],
        },
      },
      selectedCoverage: 'c',
      familyMembers: [],
      submittedAt: new Date('2024-01-01'),
      selfDetails: {},
      policyData: {},
      prefillData: {},
    });
    // self + 2 surviving dependents ({dependent:null} maps to {dependent:null} which is truthy item)
    expect(view.members.length).toBeGreaterThanOrEqual(2);
    const directMember = view.members.find((m) => m.name === 'Direct');
    expect(directMember).toBeTruthy();
    expect(directMember.relation).toBe('Father');
  });
});

describe('toSubmittedEnrollmentViewModel', () => {
  it('builds a view model with provided values', () => {
    const submittedAt = new Date('2024-07-04T00:00:00.000Z');
    const vm = toSubmittedEnrollmentViewModel({
      familyMembers: [{ id: 'm1', name: 'Child', relation: 'son' }],
      submittedAt,
      referenceId: 'REF-123',
      provider: 'Acme',
      validity: 'Till 2025',
      plan: 'Silver',
      selfDetails: { name: 'Jane', dob: 'Jan 01', gender: 'F' },
    });

    expect(vm.referenceId).toBe('REF-123');
    expect(vm.provider).toBe('Acme');
    expect(vm.validity).toBe('Till 2025');
    expect(vm.plan).toBe('Silver');
    expect(vm.premium).toBe('-');
    expect(vm.coverageAmount).toBe('-');
    expect(vm.members).toHaveLength(2);
    expect(vm.members[0]).toMatchObject({
      id: 'self-member',
      name: 'Jane',
      relation: 'Employee (Self)',
    });
    expect(vm.members[1]).toMatchObject({ id: 'm1', name: 'Child', relation: 'son' });
    expect(typeof vm.submittedOn).toBe('string');
    expect(vm.submittedOn).not.toBe('');
  });

  it('generates a reference id and uses defaults when optional values are missing', () => {
    const submittedAt = new Date('2024-07-04T00:00:00.000Z');
    const vm = toSubmittedEnrollmentViewModel({
      familyMembers: [],
      submittedAt,
      selfDetails: undefined,
    });

    // createReferenceId('INS-<year>-<last5 of getTime>')
    expect(vm.referenceId).toMatch(/^INS-2024-\d{5}$/);
    expect(vm.provider).toBe('-');
    expect(vm.validity).toBe('-');
    expect(vm.plan).toBe('-');
    expect(vm.members).toHaveLength(1);
    expect(vm.members[0].name).toBe('-');
    expect(vm.members[0].relation).toBe('Employee (Self)');
  });
});
