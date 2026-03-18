import { describe, expect, it } from 'vitest';

import { isAdminUser, isArAdmin, isFinanceUser } from '../use-auth';

describe('use-auth access helpers', () => {
  it('treats admins as finance users', () => {
    expect(isAdminUser({ role: 'admin' })).toBe(true);
    expect(isFinanceUser({ role: 'admin' })).toBe(true);
  });

  it('accepts finance access from the user role', () => {
    expect(isArAdmin({ role: 'ar_admin' })).toBe(true);
    expect(isFinanceUser({ role: 'ar_admin' })).toBe(true);
    expect(isFinanceUser({ role: 'ar_user' })).toBe(true);
  });

  it('accepts finance access from normalized group strings', () => {
    expect(isFinanceUser({ groups: [' AR_ADMIN '] })).toBe(true);
    expect(isFinanceUser({ groups: ['ar_user'] })).toBe(true);
    expect(isFinanceUser({ groups: ['aziron_eng_stakeholders_infra_engg'] })).toBe(true);
    expect(isFinanceUser({ groups: ['aziron_eng_stakeholders_infra_engg_gs'] })).toBe(true);
    expect(isFinanceUser({ groups: ['aziron_eng_stakeholders_digital'] })).toBe(true);
    expect(isFinanceUser({ groups: ['aziron_eng_stakeholders_digital_gs'] })).toBe(true);
    expect(isFinanceUser({ groups: ['aziron_eng_stakeholders_gb_staffing'] })).toBe(true);
  });

  it('accepts finance access from group objects', () => {
    expect(isFinanceUser({ groups: [{ name: 'AR_USER' }] })).toBe(true);
    expect(isFinanceUser({ groups: [{ code: 'ar_admin' }] })).toBe(true);
    expect(isFinanceUser({ groups: [{ slug: 'ar_user' }] })).toBe(true);
    expect(
      isFinanceUser({ groups: [{ name: 'AZIRON_ENG_STAKEHOLDERS_DIGITAL_GS' }] })
    ).toBe(true);
  });

  it('rejects non-finance users', () => {
    expect(isArAdmin({ role: 'member', groups: ['engineering'] })).toBe(false);
    expect(isFinanceUser({ role: 'member', groups: ['engineering'] })).toBe(false);
  });
});
