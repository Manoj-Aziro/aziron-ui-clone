import { describe, expect, it } from 'vitest';

import { isAdminUser, isArAdmin, isFinanceUser, isStakeholdersUser } from '../use-auth';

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
    expect(isFinanceUser({ groups: [{ name: 'AZIRON_ENG_STAKEHOLDERS_DIGITAL_GS' }] })).toBe(
      false
    );
  });

  it('accepts stakeholder access from stakeholder groups', () => {
    expect(isStakeholdersUser({ groups: ['aziron_eng_stakeholders_infra_engg'] })).toBe(true);
    expect(isStakeholdersUser({ groups: ['aziron_eng_stakeholders_infra_engg_gs'] })).toBe(true);
    expect(isStakeholdersUser({ groups: ['aziron_eng_stakeholders_digital'] })).toBe(true);
    expect(isStakeholdersUser({ groups: ['aziron_eng_stakeholders_digital_gs'] })).toBe(true);
    expect(isStakeholdersUser({ groups: ['aziron_eng_stakeholders_gb_staffing'] })).toBe(true);
    expect(
      isStakeholdersUser({ groups: [{ name: 'AZIRON_ENG_STAKEHOLDERS_DIGITAL_GS' }] })
    ).toBe(true);
  });

  it('rejects non-finance users', () => {
    expect(isArAdmin({ role: 'member', groups: ['engineering'] })).toBe(false);
    expect(isFinanceUser({ role: 'member', groups: ['engineering'] })).toBe(false);
    expect(isArAdmin({ role: 'admin', super_user: true, groups: ['engineering'] })).toBe(false);
    expect(isFinanceUser({ role: 'admin', super_user: true, groups: ['engineering'] })).toBe(
      false
    );
  });
});
