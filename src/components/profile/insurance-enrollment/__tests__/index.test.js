import { describe, it, expect, vi } from 'vitest';

// Stub the heavy form-sections module so the barrel can resolve named exports
vi.mock('../EnrollmentFormSections', () => ({
  ConsentAndActions: () => null,
  CoverageSection: () => null,
  EnrollmentDeadline: () => null,
  EnrollmentHeader: () => null,
  FamilySection: () => null,
  MobileSummaryButton: () => null,
  SelfInsuranceSection: () => null,
  StickySummary: () => null,
}));

vi.mock('../ReviewConfirmModal', () => ({ default: () => null }));
vi.mock('../SubmittedEnrollmentView', () => ({ default: () => null }));

import * as barrel from '../index';

describe('insurance-enrollment index barrel', () => {
  it('re-exports all form section components', () => {
    expect(barrel.ConsentAndActions).toBeDefined();
    expect(barrel.CoverageSection).toBeDefined();
    expect(barrel.EnrollmentDeadline).toBeDefined();
    expect(barrel.EnrollmentHeader).toBeDefined();
    expect(barrel.FamilySection).toBeDefined();
    expect(barrel.MobileSummaryButton).toBeDefined();
    expect(barrel.SelfInsuranceSection).toBeDefined();
    expect(barrel.StickySummary).toBeDefined();
  });

  it('re-exports modal, view and normalizeEnrollmentDraft', () => {
    expect(barrel.ReviewConfirmModal).toBeDefined();
    expect(barrel.SubmittedEnrollmentView).toBeDefined();
    expect(typeof barrel.normalizeEnrollmentDraft).toBe('function');
  });
});
