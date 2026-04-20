import { describe, expect, it } from 'vitest';

import { CreateVaultDialog, VaultTable } from '../index';

describe('vault index exports', () => {
  it('exports CreateVaultDialog and VaultTable symbols', () => {
    expect(typeof CreateVaultDialog).toBe('function');
    expect(typeof VaultTable).toBe('function');
  });
});
