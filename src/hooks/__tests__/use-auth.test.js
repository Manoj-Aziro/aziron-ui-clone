import { describe, expect, it } from 'vitest';

import {
  isAdminUser,
  isArAdmin,
  isFinanceUser,
  isInterviewAdminUser,
  getSignalRole,
  isSignalAdmin,
  isSignalResponder,
  isStakeholdersUser,
  isVisitorManagementUser,
} from '../use-auth';

describe('use-auth access helpers', () => {
  it('still detects admin users separately from finance access', () => {
    expect(isAdminUser({ role: 'admin' })).toBe(true);
    expect(isAdminUser({ super_user: true })).toBe(true);
    expect(isFinanceUser({ role: 'admin' })).toBe(false);
    expect(isFinanceUser({ super_user: true })).toBe(false);
  });

  it('accepts finance access only from allowed groups', () => {
    expect(isArAdmin({ groups: ['ar_admin'] })).toBe(true);
    expect(isFinanceUser({ groups: ['ar_admin'] })).toBe(true);
    expect(isFinanceUser({ groups: ['ar_user'] })).toBe(true);
    expect(isFinanceUser({ role: 'ar_admin' })).toBe(false);
    expect(isFinanceUser({ role: 'ar_user' })).toBe(false);
  });

  it('accepts finance access from normalized group strings', () => {
    expect(isFinanceUser({ groups: [' AR_ADMIN '] })).toBe(true);
    expect(isFinanceUser({ groups: ['ar_user'] })).toBe(true);
    expect(isFinanceUser({ groups: ['aziron_eng_stakeholders_infra_engg'] })).toBe(false);
  });

  it('accepts finance access from group objects', () => {
    expect(isFinanceUser({ groups: [{ name: 'AR_USER' }] })).toBe(true);
    expect(isFinanceUser({ groups: [{ code: 'ar_admin' }] })).toBe(true);
    expect(isFinanceUser({ groups: [{ slug: 'ar_user' }] })).toBe(true);
    expect(isFinanceUser({ groups: [{ name: 'AZIRON_ENG_STAKEHOLDERS_DIGITAL_GS' }] })).toBe(false);
  });

  it('accepts stakeholder access from stakeholder groups', () => {
    expect(isStakeholdersUser({ groups: ['aziron_eng_stakeholders_infra_engg'] })).toBe(true);
    expect(isStakeholdersUser({ groups: ['aziron_eng_stakeholders_infra_engg_gs'] })).toBe(true);
    expect(isStakeholdersUser({ groups: ['aziron_eng_stakeholders_digital'] })).toBe(true);
    expect(isStakeholdersUser({ groups: ['aziron_eng_stakeholders_digital_gs'] })).toBe(true);
    expect(isStakeholdersUser({ groups: ['aziron_eng_stakeholders_gb_staffing'] })).toBe(true);
    expect(isStakeholdersUser({ groups: [{ name: 'AZIRON_ENG_STAKEHOLDERS_DIGITAL_GS' }] })).toBe(
      true
    );
  });

  it('accepts Talent Assurance access from every Phase 1 TA group', () => {
    expect(isInterviewAdminUser({ groups: ['az_ta_admin'] })).toBe(true);
    expect(isInterviewAdminUser({ groups: ['az_ta_recruiter'] })).toBe(true);
    expect(isInterviewAdminUser({ groups: ['az_ta_panelist'] })).toBe(true);
    expect(isInterviewAdminUser({ groups: ['az_ta_viewer'] })).toBe(true);
  });

  it('accepts Talent Assurance access from normalized group objects and admin users', () => {
    expect(isInterviewAdminUser({ groups: [{ name: ' AZ_TA_RECRUITER ' }] })).toBe(true);
    expect(isInterviewAdminUser({ groups: [{ code: 'AZ_TA_PANELIST' }] })).toBe(true);
    expect(isInterviewAdminUser({ groups: [{ slug: 'az_ta_viewer' }] })).toBe(true);
    expect(isInterviewAdminUser({ role: 'admin', groups: ['engineering'] })).toBe(true);
    expect(isInterviewAdminUser({ super_user: true, groups: ['engineering'] })).toBe(true);
  });

  it('rejects users without Talent Assurance groups', () => {
    expect(isInterviewAdminUser({ groups: ['engineering'] })).toBe(false);
    expect(isInterviewAdminUser({ groups: ['ar_user'] })).toBe(false);
  });

  it('rejects non-finance users', () => {
    expect(isArAdmin({ role: 'member', groups: ['engineering'] })).toBe(false);
    expect(isFinanceUser({ role: 'member', groups: ['engineering'] })).toBe(false);
    expect(isArAdmin({ role: 'admin', super_user: true, groups: ['engineering'] })).toBe(false);
    expect(isFinanceUser({ role: 'admin', super_user: true, groups: ['engineering'] })).toBe(false);
  });

  it('accepts Visitor Management access from provisioned and shorthand groups', () => {
    expect(isVisitorManagementUser({ groups: ['az_visitor_admin'] })).toBe(true);
    expect(isVisitorManagementUser({ groups: ['az_visitor_security'] })).toBe(true);
    expect(isVisitorManagementUser({ groups: [{ name: ' VISITOR_ADMIN ' }] })).toBe(true);
    expect(isVisitorManagementUser({ groups: [{ slug: 'visitor_security' }] })).toBe(true);
    expect(isVisitorManagementUser({ groups: ['ar_admin'] })).toBe(false);
  });

  it('maps Signal groups to viewer, responder, and admin capabilities', () => {
    expect(getSignalRole({ groups: ['az_signal_viewer'] })).toBe('viewer');
    expect(getSignalRole({ groups: ['az_signal_user'] })).toBe('responder');
    expect(getSignalRole({ groups: [{ name: 'AZ_SIGNAL_ADMIN' }] })).toBe('admin');
    expect(isSignalResponder({ groups: ['az_signal_viewer'] })).toBe(false);
    expect(isSignalResponder({ groups: ['az_signal_user'] })).toBe(true);
    expect(isSignalAdmin({ role: 'admin' })).toBe(true);
  });
});
