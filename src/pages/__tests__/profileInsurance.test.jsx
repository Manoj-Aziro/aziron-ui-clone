import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ProfileInsurance from '../ProfileInsurance';

const mocks = vi.hoisted(() => ({
  outletProps: null,
}));

vi.mock('react-router-dom', () => ({
  Outlet: (props) => {
    mocks.outletProps = props;
    return <div data-testid="outlet" />;
  },
}));

describe('ProfileInsurance page', () => {
  beforeEach(() => {
    mocks.outletProps = null;
  });

  it('renders the nested insurance route outlet', () => {
    render(<ProfileInsurance />);
    expect(screen.getByTestId('outlet')).toBeInTheDocument();
  });

  it('provides no outlet context now that the policy preview sheet is gone', () => {
    // The policy document is linked directly from InsuranceDetailsCard, so this layout no
    // longer owns any sheet state. Child routes must not depend on an outlet context here.
    render(<ProfileInsurance />);
    expect(mocks.outletProps.context).toBeUndefined();
  });
});
